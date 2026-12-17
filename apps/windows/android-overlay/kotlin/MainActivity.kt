package com.myt.transcript.desktop

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.util.Locale

/**
 * 覆写 Tauri 生成的 MainActivity：保留 enableEdgeToEdge，再补两条「把音频弄进来」的路。
 *
 * 1) 系统文件选择器（SAF）：应用内「选择音频」按钮 → ImportBridge.pick() → OpenMultipleDocuments()。
 * 2) 用其他应用打开 / 分享到：文件管理器、网盘、微信里点「用其他应用打开」直接进这里。
 *
 * 两条路都只做一件事：把 content:// 的字节拷进 files/Import，剩下的索引交给既有 local_scan。
 * Android 11+ 已经进不去 Android/data/，所以这里是真机唯一可用的投喂入口。
 */
class MainActivity : TauriActivity() {
    private var backCallback: OnBackPressedCallback? = null

    private companion object {
        /** 返回 boolean，evaluateJavascript 的回调值就是 "true" / "false"（字符串会被 JSON 再包一层引号）。 */
        const val BACK_PROBE =
            "(function(){try{return !!(window.__mtAndroidBack&&window.__mtAndroidBack())}catch(e){return false}})()"
    }

    private val pickAudio =
        registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            if (uris.isNullOrEmpty()) return@registerForActivityResult
            val app = applicationContext
            Thread {
                var imported = 0
                uris.forEach { if (copyIntoImport(app, it)) imported++ }
                if (imported > 0) ImportBridge.markImported(imported)
            }.start()
        }

    /** 分享进来的 MediaStore 音频/视频：先拿到读媒体权限再拷，权限回来补做一次。 */
    private var pendingImport: Uri? = null
    private val askImportPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val uri = pendingImport
            pendingImport = null
            if (uri == null) return@registerForActivityResult
            if (granted) copyAsync(uri)
            else Log.w("MyTranscript", "import permission denied: $uri")
        }

    private fun mediaPermissionFor(uri: Uri): String? {
        if (uri.scheme != "content") return null
        val perm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val type = contentResolver.getType(uri) ?: ""
            if (type.startsWith("video/")) Manifest.permission.READ_MEDIA_VIDEO
            else Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        return if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) null else perm
    }

    private fun importUri(uri: Uri) {
        val perm = mediaPermissionFor(uri)
        if (perm != null) {
            pendingImport = uri
            askImportPermission.launch(perm)
            return
        }
        copyAsync(uri)
    }

    private fun copyAsync(uri: Uri) {
        val app = applicationContext
        Thread {
            if (copyIntoImport(app, uri)) ImportBridge.markImported(1)
        }.start()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Android 15/16 强制 edge-to-edge，默认 enableEdgeToEdge() 会按系统深浅决定状态栏图标明暗；
        // 系统是浅色、App 内是深色主题时，深色图标压在近黑底上等于看不见，状态栏那一条读作「全黑」。
        // 两条系统栏都设成透明 + 浅色图标（SystemBarStyle.dark = 深色背景配浅色图标），
        // 窗口底色再设成 App 的深色底，WebView 还没盖上来那几帧也不再是纯黑。
        // 图标明暗随后由 syncSystemBarIcons() 按页面实际 --bg 亮度纠正（浅色主题要深色图标）。
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(ColorDrawable(Color.parseColor("#0A0E15")))
        applyEdgeToEdge()
        ImportBridge.attach(this)
        MediaBridge.attach(this)
        CaptionOverlay.attach(this)
        handleIntent(intent)
        SystemBarSync.attach(this)
        bindSystemInsets()
        bindBackKey()
    }

    /**
     * 系统栏每次回到前台都可能被系统/输入法/分屏重置。这里不做一次性设置，
     * 而是在 onResume / 窗口重新聚焦 / 配置变化时重新声明：
     * 1) decor 不替系统留白（内容画到状态栏和导航条下面）；
     * 2) 两条系统栏透明，并关掉对比度纱（否则浅色内容上会周期性压出一条灰带）；
     * 3) 刘海区按 always 布局，避免状态栏高度变化时顶栏被切。
     */
    private fun applyEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            @Suppress("DEPRECATION")
            window.statusBarColor = Color.TRANSPARENT
            @Suppress("DEPRECATION")
            window.navigationBarColor = Color.TRANSPARENT
        }
        val attrs = window.attributes
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            attrs.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            attrs.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        window.attributes = attrs
    }

    /**
     * 安卓 WebView 的 env(safe-area-inset-top) 恒为 0，CSS 里只能拿 24px 兜底；
     * 这台真机状态栏实际 42dp，24px 会让顶栏和状态栏交错，封面/壁纸也铺不上去。
     * 把系统真实 inset 换算成 CSS px 写到根变量，页面重载后由每秒同步补回。
     */
    private fun bindSystemInsets() {
        val decor = window.decorView
        ViewCompat.setOnApplyWindowInsetsListener(decor) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val density = resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
            SystemBarSync.updateInsets(
                maxOf(24f, bars.top / density),
                maxOf(0f, bars.bottom / density),
            )
            insets
        }
        ViewCompat.requestApplyInsets(decor)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) return
        applyEdgeToEdge()
        ViewCompat.requestApplyInsets(window.decorView)
        SystemBarSync.start(this)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        applyEdgeToEdge()
        ViewCompat.requestApplyInsets(window.decorView)
        SystemBarSync.start(this)
    }

    override fun onResume() {
        super.onResume()
        applyEdgeToEdge()
        ViewCompat.requestApplyInsets(window.decorView)
        SystemBarSync.start(this)
    }

    /**
     * 系统返回键交给页面消费。
     *
     * 以前没有任何返回处理：在播客库→节目→单集进了三层、或在「更多」面板开着、或正在播放页，
     * 按返回一律直接杀掉进程（音频跟着没）。这里只做转发，真正的层级顺序在
     * `src/player-js/17-mobile-nav.js` 的 `handleAndroidBack()`：
     * 收弹层 → 播放页退回来源页 → 路由后退 → 都没有才返回 false。
     *
     * evaluateJavascript 结果只在页面明确回 "true" 时才算处理过；页面没加载完、或脚本抛错，
     * 一律按「没处理」走系统默认行为（退到后台），不会出现按返回没反应。
     */
    private fun bindBackKey() {
        val callback = object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = SystemBarSync.findWebView(window.decorView)
                if (wv == null) { fallthroughBack(); return }
                wv.evaluateJavascript(BACK_PROBE) { raw ->
                    if (raw?.trim() != "true") fallthroughBack()
                }
            }
        }
        backCallback = callback
        onBackPressedDispatcher.addCallback(this, callback)
    }

    /** 依次关掉自己的回调、走系统默认（退出到桌面），再把回调装回来。 */
    private fun fallthroughBack() {
        val cb = backCallback ?: run { finish(); return }
        if (!cb.isEnabled) { finish(); return }
        cb.isEnabled = false
        onBackPressedDispatcher.onBackPressed()
        cb.isEnabled = true
    }

    override fun onPause() {
        SystemBarSync.stop()
        super.onPause()
    }

    /** 主题可以在 App 内随时切换，这里每秒对一次页面底色，值变了才改系统栏图标。 */
    internal fun syncSystemBarIcons() {
        val wv = SystemBarSync.findWebView(window.decorView) ?: return
        if (!SystemBarSync.webviewReady) {
            // WebView 自己会给"整页滚动"画一条原生 overlay 滚动条，位置贴着屏幕最左边，
            // 375dp 下只有 1～2 CSS px 宽、两端圆头，看着就是界面左缘平白多了一道缝。
            // 页面内滚动容器各有一套，这条系统条纯属多余，直接关掉。
            wv.isVerticalScrollBarEnabled = false
            wv.isHorizontalScrollBarEnabled = false
            wv.overScrollMode = View.OVER_SCROLL_NEVER
            SystemBarSync.webviewReady = true
        }
        // 探针既取明暗也取实际渲染色：切浅色主题时图标要变深，窗口底色也得跟着走，
        // 否则状态栏透明区透出的还是这里写死的深色，又分出一条边。
        // --bg 可能是 var(--m3-surface) 这种引用（青瓷主题就是），所以要读解析后的
        // background-color，body 透明就往上找 .app / html。
        // 同时把系统真实 inset 写回 --safe-t/--safe-b：页面重载会丢掉上一次的根变量，
        // 每秒补一次，才不会出现「刚打开是沉浸式、翻两页又压回 24px」。
        val safeCss = "try{var r=document.documentElement.style;" +
            "r.setProperty('--safe-t','" + String.format(Locale.US, "%.2f", SystemBarSync.safeTop) + "px');" +
            "r.setProperty('--safe-b','" + String.format(Locale.US, "%.2f", SystemBarSync.safeBottom) + "px');" +
            "}catch(e){}"
        val probe = "(function(){try{" + safeCss +
            "var pick=function(el){if(!el)return null;var c=getComputedStyle(el).backgroundColor;" +
            "if(!c)return null;" +
            "var m=/rgba?\\(([0-9.]+)[, ]+([0-9.]+)[, ]+([0-9.]+)(?:[, ]+([0-9.]+))?/.exec(c);" +
            "if(!m)return null;if(m[4]!==undefined&&+m[4]<0.5)return null;" +
            "return [+m[1],+m[2],+m[3]]};" +
            "var rgb=pick(document.body)||pick(document.querySelector('.app'))||pick(document.documentElement)||[10,14,21];" +
            "var hx='#'+rgb.map(function(n){var s=Math.round(Math.max(0,Math.min(255,n))).toString(16);return s.length<2?'0'+s:s}).join('');" +
            "var l=(0.299*rgb[0]+0.587*rgb[1]+0.114*rgb[2])/255;" +
            "return (l>0.55?'light':'dark')+'|'+hx}catch(e){return 'dark|#0a0e15'}})()"
        wv.evaluateJavascript(probe) { value ->
            val raw = value ?: ""
            val hex = Regex("#[0-9a-fA-F]{6}").find(raw)?.value ?: "#0a0e15"
            if (SystemBarSync.lastBg != hex) {
                SystemBarSync.lastBg = hex
                try {
                    val color = Color.parseColor(hex)
                    window.setBackgroundDrawable(ColorDrawable(color))
                } catch (e: IllegalArgumentException) {
                    Log.w("MyTranscript", "bad bg color: $hex", e)
                }
            }
            // 系统栏外观会被输入法、通知栏和分屏重置。这里每次同步都重新声明一遍，
            // 不能只记 lastLight 后等它变化——那时图标已经和底色同色，看着就是「状态栏失效」。
            val lightBg = raw.contains("light")
            SystemBarSync.lastLight = lightBg
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller?.isAppearanceLightStatusBars = lightBg
            controller?.isAppearanceLightNavigationBars = lightBg
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        // 分享文字/链接：浏览器里「分享到 MyTranscript」走这条，交给前端去订阅；
        // 没有链接的纯文本也推过去，由前端提示「分享里没有链接」——不推就是静默吞掉。
        if (intent?.action == Intent.ACTION_SEND) {
            @Suppress("DEPRECATION")
            val stream: Uri? = intent.getParcelableExtra(Intent.EXTRA_STREAM)
            val text = intent.getStringExtra(Intent.EXTRA_TEXT)
                ?: intent.getStringExtra(Intent.EXTRA_SUBJECT)
            if (!text.isNullOrBlank() && stream == null) {
                ShareBridge.push(text)
                return
            }
        }
        val uri: Uri = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        } ?: return
        // http(s) 的 ACTION_VIEW 是用户点了链接落到本应用（清单里只接受分享，不抢浏览器）。
        if (uri.scheme == "http" || uri.scheme == "https") {
            ShareBridge.push(uri.toString())
            return
        }
        importUri(uri)
    }

    fun launchPicker() {
        pickAudio.launch(arrayOf("audio/*", "video/*"))
    }

    private fun copyIntoImport(context: Context, uri: Uri): Boolean {
        val dir = File(context.getExternalFilesDir(null), "Import").apply { mkdirs() }
        val raw = displayName(context, uri) ?: "imported-${System.currentTimeMillis()}"
        val name = raw.replace(Regex("[\\\\/:*?\"<>|]"), "_")
        var target = File(dir, name)
        var n = 1
        while (target.exists()) {
            target = File(dir, "${n}_$name")
            n++
        }
        return try {
            val input = context.contentResolver.openInputStream(uri) ?: return false
            input.use { src -> target.outputStream().use { dst -> src.copyTo(dst) } }
            if (target.length() == 0L) {
                target.delete()
                return false
            }
            Log.i("MyTranscript", "import -> ${target.absolutePath} (${target.length()} bytes)")
            true
        } catch (e: Exception) {
            Log.w("MyTranscript", "import failed: ${e.message}", e)
            false
        }
    }

    private fun displayName(context: Context, uri: Uri): String? {        if (uri.scheme == "file") return uri.lastPathSegment
        return try {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor ->
                    if (cursor.moveToFirst()) cursor.getString(0) else null
                }
                ?: uri.lastPathSegment
        } catch (e: Exception) {
            uri.lastPathSegment
        }
    }
}

/**
 * 状态栏 / 导航栏图标明暗跟随页面 --bg：App 内主题和系统深浅是两件事，
 * 前台每秒对一次 WebView 的底色亮度，档位变了才动 insets controller。
 * 轮询本身很便宜（一次 evaluateJavascript），且切后台就停。
 */
internal object SystemBarSync {
    var lastLight: Boolean? = null
    var lastBg: String? = null
    var webviewReady: Boolean = false
    var safeTop: Float = 24f
    var safeBottom: Float = 0f
    private var host: MainActivity? = null
    private var ticking = false
    private val handler = Handler(Looper.getMainLooper())

    fun updateInsets(top: Float, bottom: Float) {
        val t = Math.round(top * 100) / 100f
        val b = Math.round(bottom * 100) / 100f
        if (Math.abs(t - safeTop) < 0.01f && Math.abs(b - safeBottom) < 0.01f) return
        safeTop = t
        safeBottom = b
        host?.syncSystemBarIcons()
    }

    private val tick = object : Runnable {
        override fun run() {
            host?.syncSystemBarIcons()
            if (ticking) handler.postDelayed(this, 1000L)
        }
    }

    fun attach(activity: MainActivity) { host = activity }

    fun start(activity: MainActivity) {
        host = activity
        if (ticking) return
        ticking = true
        handler.postDelayed(tick, 400L)
    }

    fun stop() {
        ticking = false
        handler.removeCallbacks(tick)
    }

    fun findWebView(root: View): WebView? {
        if (root is WebView) return root
        if (root is ViewGroup) {
            for (i in 0 until root.childCount) {
                val hit = findWebView(root.getChildAt(i))
                if (hit != null) return hit
            }
        }
        return null
    }
}

