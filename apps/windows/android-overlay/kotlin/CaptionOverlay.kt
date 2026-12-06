package com.myt.transcript.desktop

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/**
 * 安卓的系统级悬浮字幕：WindowManager 直接叠一层，退出到桌面 / 切到别的应用也能看见。
 *
 * 桌面那套是独立的 captions 窗口（`floatingCaptions`）；安卓没有多窗口，只能这么叠。
 * 文字由前端在实时识别期间推过来（`overlay_caption_update`），关掉识别就隐藏。
 * 需要 SYSTEM_ALERT_WINDOW：第一次用时 `permission(true)` 把用户送去系统设置。
 *
 * 失败只打日志，不影响识别本身。
 */
object CaptionOverlay {
    private const val TAG = "MyTranscript"
    private const val BG = 0xF20B0F17.toInt()
    private const val LINE = 0x33FFFFFF
    private const val INK = 0xFFF2F5FA.toInt()
    private const val MUTED = 0xFF9FB0C8.toInt()

    private var host: MainActivity? = null
    private var root: LinearLayout? = null
    private var en: TextView? = null
    private var zh: TextView? = null
    private var params: WindowManager.LayoutParams? = null
    private var added = false
    private val main = Handler(Looper.getMainLooper())

    fun attach(activity: MainActivity) {
        host = activity
    }

    /** 由 Rust 的 overlay_caption_update 调用；随时可能来自 JNI 线程。 */
    @JvmStatic
    fun update(json: String) {
        main.post { apply(json) }
    }

    /** 有没有悬浮窗权限；request=true 时没权限就打开系统设置页。 */
    @JvmStatic
    fun permission(request: Boolean): Boolean {
        val act = host ?: return false
        if (canDraw(act)) return true
        if (request) {
            try {
                act.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + act.packageName)
                    )
                )
            } catch (e: Exception) {
                Log.w(TAG, "open overlay settings failed: ${e.message}")
            }
        }
        return false
    }

    private fun canDraw(act: Context): Boolean = try {
        Settings.canDrawOverlays(act)
    } catch (e: Exception) {
        false
    }

    private fun apply(json: String) {
        val act = host ?: return
        val o = try {
            JSONObject(json)
        } catch (e: Exception) {
            Log.w(TAG, "overlay payload 不是 JSON: ${e.message}")
            return
        }
        if (!o.optBoolean("show")) {
            hide()
            return
        }
        val text = o.optString("text", "")
        val zhText = o.optString("zh", "")
        if (text.isEmpty() && zhText.isEmpty()) {
            hide()
            return
        }
        if (!canDraw(act)) {
            hide()
            return
        }
        val card = ensureView(act)
        en?.text = text
        en?.visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
        zh?.text = zhText
        zh?.visibility = if (zhText.isEmpty()) View.GONE else View.VISIBLE
        if (!added) {
            try {
                windowManager(act).addView(card, params)
                added = true
            } catch (e: Exception) {
                Log.w(TAG, "add overlay failed: ${e.message}")
            }
        } else {
            // 文字一变窗口高度就变；不重新下发布局，叠加层会停在上一帧（实测 webview 宿主下不刷新）。
            val lp = params
            if (lp != null) {
                try {
                    windowManager(act).updateViewLayout(card, lp)
                } catch (e: Exception) {
                    Log.w(TAG, "update overlay failed: ${e.message}")
                }
            }
        }
        card.invalidate()
    }

    private fun hide() {
        val act = host ?: return
        if (!added) return
        val card = root ?: return
        try {
            windowManager(act).removeView(card)
        } catch (e: Exception) {
            Log.w(TAG, "remove overlay failed: ${e.message}")
        }
        added = false
    }

    private fun windowManager(act: Context): WindowManager =
        act.applicationContext.getSystemService(WindowManager::class.java)

    private fun ensureView(act: Context): LinearLayout {
        root?.let { return it }
        val ctx = act.applicationContext
        val box = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(ctx, 16), dp(ctx, 12), dp(ctx, 16), dp(ctx, 12))
            background = GradientDrawable().apply {
                cornerRadius = dp(ctx, 14).toFloat()
                setColor(BG)
                setStroke(dp(ctx, 1), LINE)
            }
        }
        val enView = TextView(ctx).apply {
            setTextColor(INK)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            maxLines = 3
            ellipsize = TextUtils.TruncateAt.END
            setLineSpacing(0f, 1.15f)
        }
        val zhView = TextView(ctx).apply {
            setTextColor(MUTED)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            maxLines = 3
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(ctx, 4), 0, 0)
            setLineSpacing(0f, 1.15f)
        }
        box.addView(enView)
        box.addView(zhView)
        val width = (ctx.resources.displayMetrics.widthPixels * 0.92f).toInt()
        val type = if (Build.VERSION.SDK_INT >= 26) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val lp = WindowManager.LayoutParams(
            width,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            y = dp(ctx, 150)
            alpha = 1f
        }
        root = box
        en = enView
        zh = zhView
        params = lp
        return box
    }

    private fun dp(ctx: Context, value: Int): Int =
        (value * ctx.resources.displayMetrics.density).toInt()
}
