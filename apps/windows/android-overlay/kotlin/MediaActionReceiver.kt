package com.myt.transcript.desktop

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * 通知栏三颗按钮的接收器。只是把 Intent action 翻成网页里的播放动作，
 * 真正的「上一集 / 播放暂停 / 下一集」仍在 JS 里（与桌面 `myt://media` 同一条链路）。
 */
class MediaActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            MediaBridge.ACTION_PLAY -> MediaBridge.command("play")
            MediaBridge.ACTION_PAUSE -> MediaBridge.command("pause")
            MediaBridge.ACTION_NEXT -> MediaBridge.command("next")
            MediaBridge.ACTION_PREV -> MediaBridge.command("prev")
        }
    }
}
