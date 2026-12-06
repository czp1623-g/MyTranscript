package com.myt.transcript.desktop

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject

/**
 * 安卓的媒体会话：把网页里的播放状态抬到系统层，换来通知栏 / 锁屏 / 蓝牙耳机键的控制。
 *
 * 桌面那套是 `navigator.mediaSession` + 全局媒体键（Windows 独有）；安卓 WebView 不会把
 * mediaSession 接到系统，所以只能在 Kotlin 侧建真 MediaSession，再由 Rust 命令
 * `media_session_update` 每秒推一次状态。系统按键回调统一走
 * `window.__mtMediaCmd(cmd, arg)`，和桌面 `myt://media` 落到同一组播放动作。
 *
 * 失败只打日志，不影响播放本身（与 TranscribeService / wake_lock 同一原则）。
 */
object MediaBridge {
    private const val TAG = "MyTranscript"
    private const val CHANNEL = "myt-playback"
    private const val NOTIF_ID = 4102
    private const val PERM_REQ = 4103

    /** 通知栏三颗按钮的动作：MediaActionReceiver 收到后原样转给网页。 */
    const val ACTION_PLAY = "com.myt.transcript.desktop.MEDIA_PLAY"
    const val ACTION_PAUSE = "com.myt.transcript.desktop.MEDIA_PAUSE"
    const val ACTION_NEXT = "com.myt.transcript.desktop.MEDIA_NEXT"
    const val ACTION_PREV = "com.myt.transcript.desktop.MEDIA_PREV"

    private var host: MainActivity? = null
    private var session: MediaSession? = null
    private var askedNotif = false
    private var lastSig = ""
    private var lastPost = 0L
    private val main = Handler(Looper.getMainLooper())

    fun attach(activity: MainActivity) {
        host = activity
    }

    /** 由 Rust 的 media_session_update 调用；随时可能来自 JNI 工作线程。 */
    @JvmStatic
    fun update(json: String) {
        main.post { apply(json) }
    }

    /** 通知栏按钮 / 系统媒体键的落点。 */
    fun command(cmd: String, arg: Double = 0.0) {
        val act = host ?: return
        act.runOnUiThread {
            val wv = SystemBarSync.findWebView(act.window.decorView) ?: return@runOnUiThread
            val payload = if (cmd == "seek") String.format(java.util.Locale.US, "%.3f", arg) else "0"
            val js = "(function(){try{window.__mtMediaCmd&&window.__mtMediaCmd(" +
                JSONObject.quote(cmd) + "," + payload + ")}catch(e){}})()"
            wv.evaluateJavascript(js, null)
        }
    }

    private fun apply(json: String) {
        val act = host ?: return
        val o = try {
            JSONObject(json)
        } catch (e: Exception) {
            Log.w(TAG, "media payload 不是 JSON: ${e.message}")
            return
        }
        val s = ensureSession(act)
        if (o.optBoolean("empty")) {
            s.isActive = false
            session = null
            cancelNotif(act)
            lastSig = ""
            return
        }
        val title = o.optString("title", "")
        val artist = o.optString("artist", "MyTranscript")
        val playing = o.optBoolean("playing", false)
        val pos = o.optDouble("position", 0.0)
        val dur = o.optDouble("duration", 0.0)
        val canPrev = o.optBoolean("canPrev", false)
        val canNext = o.optBoolean("canNext", false)

        s.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "MyTranscript")
                .putLong(MediaMetadata.METADATA_KEY_DURATION, (dur * 1000).toLong())
                .build()
        )
        var actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_STOP
        if (canPrev) actions = actions or PlaybackState.ACTION_SKIP_TO_PREVIOUS
        if (canNext) actions = actions or PlaybackState.ACTION_SKIP_TO_NEXT
        s.setPlaybackState(
            PlaybackState.Builder()
                .setActions(actions)
                .setState(
                    if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    (pos * 1000).toLong(),
                    if (playing) 1f else 0f
                )
                .setBufferedPosition((dur * 1000).toLong())
                .build()
        )
        s.isActive = true

        // 标题/播放态变了立刻刷新；纯位置推进 4 秒一次就够（系统会按速率外推）。
        val sig = "$title|$artist|$playing|$canPrev|$canNext"
        val now = System.currentTimeMillis()
        if (sig != lastSig || now - lastPost > 4000) {
            lastSig = sig
            lastPost = now
            postNotif(act, s, title, artist, playing)
        }
        maybeAskNotif(act, playing)
    }

    private fun ensureSession(act: MainActivity): MediaSession {
        session?.let { return it }
        val s = MediaSession(act, "MyTranscript")
        s.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = command("play")
            override fun onPause() = command("pause")
            override fun onStop() = command("pause")
            override fun onSkipToNext() = command("next")
            override fun onSkipToPrevious() = command("prev")
            override fun onSeekTo(pos: Long) = command("seek", pos / 1000.0)
        }, main)
        s.isActive = true
        session = s
        return s
    }

    private fun postNotif(act: MainActivity, s: MediaSession, title: String, artist: String, playing: Boolean) {
        if (Build.VERSION.SDK_INT >= 33 &&
            act.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        try {
            val nm = act.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL, "播放控制", NotificationManager.IMPORTANCE_LOW)
                )
            }
            val open = act.packageManager.getLaunchIntentForPackage(act.packageName) ?: Intent(act, MainActivity::class.java)
            val content = PendingIntent.getActivity(
                act, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val builder = if (Build.VERSION.SDK_INT >= 26) {
                Notification.Builder(act, CHANNEL)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(act)
            }
            val notif = builder
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title.ifEmpty { "MyTranscript" })
                .setContentText(artist)
                .setContentIntent(content)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setOngoing(playing)
                .addAction(action(act, ACTION_PREV, 1, android.R.drawable.ic_media_previous, "上一集"))
                .addAction(
                    action(
                        act,
                        if (playing) ACTION_PAUSE else ACTION_PLAY,
                        2,
                        if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
                        if (playing) "暂停" else "播放"
                    )
                )
                .addAction(action(act, ACTION_NEXT, 3, android.R.drawable.ic_media_next, "下一集"))
                .setStyle(
                    Notification.MediaStyle()
                        .setMediaSession(s.sessionToken)
                        .setShowActionsInCompactView(0, 1, 2)
                )
                .build()
            nm.notify(NOTIF_ID, notif)
        } catch (e: Exception) {
            Log.w(TAG, "media notification failed: ${e.message}", e)
        }
    }

    private fun action(act: Context, action: String, code: Int, icon: Int, title: String): Notification.Action {
        val i = Intent(act, MediaActionReceiver::class.java).setAction(action)
        val pi = PendingIntent.getBroadcast(
            act, code, i,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return Notification.Action.Builder(Icon.createWithResource(act, icon), title, pi).build()
    }

    private fun cancelNotif(act: Context) {
        try {
            act.getSystemService(NotificationManager::class.java).cancel(NOTIF_ID)
        } catch (e: Exception) {
            Log.w(TAG, "cancel media notification failed: ${e.message}")
        }
    }

    /** Android 13+ 没有这条运行时授权，通知（以及系统媒体控制）不会出现。只问一次。 */
    private fun maybeAskNotif(act: MainActivity, playing: Boolean) {
        if (!playing || askedNotif || Build.VERSION.SDK_INT < 33) return
        if (act.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        askedNotif = true
        try {
            act.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PERM_REQ)
        } catch (e: Exception) {
            Log.w(TAG, "request POST_NOTIFICATIONS failed: ${e.message}")
        }
    }
}
