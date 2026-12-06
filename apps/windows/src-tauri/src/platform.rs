// 平台能力表：前端只读这一份，不再自己猜「是不是 Tauri / 是不是安卓」。
//
// 规则：这里报 true 的能力必须在该平台真的可用；宁可保守报 false，也不要在点了以后
// 才由命令返回「暂不支持」。新增能力时同时改这里、src/player-js/18-platform.js 和测试。

use serde_json::{json, Value};

/// 布尔能力键。必须与 `src/player-js/18-platform.js` 的 BOOL_KEYS 完全一致，
/// `scripts/check_arch.py` 会做跨语言比对；改一边就要改另一边。
#[allow(dead_code)]
pub const CAP_KEYS: [&str; 17] = [
    "nativeAsr",
    "localTranscribe",
    "clipTranscribe",
    "videoAsr",
    "systemAudioCapture",
    "floatingCaptions",
    "overlayCaptions",
    "miniWindow",
    "tray",
    "mediaKeys",
    "media",
    "offline",
    "assetProtocol",
    "llm",
    "localFiles",
    "shareTarget",
    "themeSwitch",
];

fn platform_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "other"
    }
}

/// 0 = 不可用；这里集中判定，避免各命令各写一套 cfg。
fn caps_value() -> Value {
    // 流式实时识别目前只有 Windows（asr.rs）；离线整集是 sherpa C API，
    // Windows 与 Android 共用同一套 offline_asr，必须分开报。
    let native_asr = cfg!(any(target_os = "windows", target_os = "android"));
    let local_asr = cfg!(any(target_os = "windows", target_os = "android"));
    let desktop = cfg!(desktop);
    let plugin_root = if std::env::var("ProgramData").is_ok() { "programdata" } else { "app_data" };
    json!({
        "platform": platform_name(),
        // 流式实时识别：sherpa-onnx C API，只有 Windows 接了真实现
        "nativeAsr": native_asr,
        // 整集预转写与「精听刚才」走离线识别
        "localTranscribe": local_asr,
        "clipTranscribe": local_asr,
        // 视频旁路转写：Windows/Android 共用 video_asr.rs（流式 Asr + symphonia 解码），
        // 2026-12-05 在 MuMu Android 15 用 http 源实测跑通，两端都报 true。
        "videoAsr": cfg!(any(target_os = "windows", target_os = "android")),
        // 系统内录（WASAPI loopback）：只有 Windows 接了真实现。
        // 安卓不报这个键：AudioPlaybackCapture 捕获不到本应用自己播的音频，
        // 电台字幕在安卓走 radio_caption.rs 的「流内解码」，与系统内录无关。
        "systemAudioCapture": cfg!(target_os = "windows"),
        // 悬浮字幕窗、迷你窗、托盘：桌面壳独有
        "floatingCaptions": desktop,
        // 系统级悬浮字幕：安卓用 WindowManager 叠一层 TextView，退出应用也能看见；
        // 桌面走 floatingCaptions 的独立窗口，不走这条通道。
        "overlayCaptions": cfg!(target_os = "android"),
        "miniWindow": desktop,
        "tray": desktop,
        "mediaKeys": cfg!(target_os = "windows"),
        // 媒体探测/切片/提取音频：只依赖 std，各端都编得进来
        "media": true,
        // 离线音频与文字稿
        "offline": true,
        // asset: 协议（tauri.conf.json 已开）
        "assetProtocol": true,
        // LLM 走 reqwest，各端可用；能不能用还要看用户填没填 Key
        "llm": true,
        // 本机文件扫描/目录选择：安卓受分区存储限制，按桌面处理
        "localFiles": desktop,
        // 接收系统分享：安卓在清单里注册 ACTION_SEND(text/plain)，浏览器分享链接
        // 直接进订阅流程；桌面还没接「用本应用打开」的 argv，先报 false。
        "shareTarget": cfg!(target_os = "android"),
        // 主题切换：2026-12-05 起安卓也放开——手机端要能选「玻璃唱片」这类
        // 只给手机写的主题包（mobileOnly 包在桌面端自己会藏起来，不靠这里挡）。
        // 锁定机制仍留在前端（themeSwitchOff / lockedThemeAllows）：哪天某个端
        // 要退回单套主题，把它报回 false 就行，不用再动 JS。
        "themeSwitch": true,
        // 插件根目录：Windows 沿用 ProgramData，其余端由 setup 落到 app_data
        "pluginRoot": plugin_root
    })
}

#[tauri::command]
pub fn platform_caps() -> Value {
    caps_value()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn platform_name_is_self_consistent() {
        let caps = caps_value();
        assert_eq!(caps["platform"], platform_name());
        let expected_root = if std::env::var("ProgramData").is_ok() { "programdata" } else { "app_data" };
        assert_eq!(caps["pluginRoot"], expected_root);
        if cfg!(target_os = "windows") {
            assert_eq!(caps["nativeAsr"], true, "Windows 必须报告原生识别可用");
            assert_eq!(caps["localTranscribe"], true, "Windows 必须报告离线整集可用");
            assert_eq!(caps["systemAudioCapture"], true, "Windows 必须报告系统内录可用");
            assert_eq!(caps["overlayCaptions"], false, "Windows 的悬浮字幕走独立窗口，不走系统叠加层");
            assert_eq!(caps["shareTarget"], false, "Windows 还没接分享目标");
            assert_eq!(caps["themeSwitch"], true, "桌面保留整套主题切换");
        } else if cfg!(target_os = "android") {
            assert_eq!(caps["nativeAsr"], true, "Android 必须报告流式实时识别可用");
            assert_eq!(caps["localTranscribe"], true, "Android 必须报告离线整集可用");
            assert_eq!(caps["videoAsr"], true, "Android 视频旁路已实测，应与桌面一致");
            assert_eq!(caps["systemAudioCapture"], false, "Android 系统内录还没接，不能虚报");
            assert_eq!(caps["overlayCaptions"], true, "Android 系统悬浮字幕已接");
            assert_eq!(caps["shareTarget"], true, "Android 已注册 ACTION_SEND 分享入口");
            assert_eq!(caps["themeSwitch"], true, "Android 也开放整套主题切换（含手机专用包）");
        } else {
            assert_eq!(caps["nativeAsr"], false, "非 Windows 端不能虚报原生识别");
            assert_eq!(caps["localTranscribe"], false, "未接离线引擎的端不能虚报整集转写");
        }
    }

    #[test]
    fn table_keeps_known_keys() {
        let caps = caps_value();
        for key in CAP_KEYS {
            assert!(caps.get(key).is_some(), "能力表缺字段：{key}");
        }
        // 14 个布尔能力 + platform / pluginRoot 两个字符串字段
        assert_eq!(
            caps.as_object().map(|o| o.len()).unwrap_or(0),
            CAP_KEYS.len() + 2,
            "能力表字段数与 CAP_KEYS 不一致"
        );
    }
}
