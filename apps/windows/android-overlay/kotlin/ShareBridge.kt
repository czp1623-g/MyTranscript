package com.myt.transcript.desktop

/**
 * 系统分享进来的链接暂存处。
 *
 * 浏览器/播客 App 点「分享」→ 系统把 ACTION_SEND(text/plain) 交给 MainActivity，
 * 那时 WebView 可能还没加载完，所以先放在这里；前端起来后通过 Rust 的
 * `share_take()` 取走（取一次就清空，不会重复订阅）。
 */
object ShareBridge {
    private var pending: String? = null

    @JvmStatic
    fun push(text: String) {
        val value = text.trim()
        if (value.isEmpty()) return
        synchronized(this) { pending = value }
    }

    /** 取走并清空；没有就返回 null。 */
    @JvmStatic
    fun take(): String? = synchronized(this) {
        val value = pending
        pending = null
        value
    }
}
