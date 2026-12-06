"""主题解耦：能力表里的 themeSwitch 决定能不能切内置主题；2026-12-05 起
各端都报 true（安卓要能选「玻璃唱片」这种只给手机写的包），锁定机制仍留在
前端，哪天某个端退回单套主题把它报回 false 即可。主题也不随数据同步跨端覆盖。

直接跑：python tests/test_theme_lock.py
"""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src" / "player-js"
SITE = ROOT / "site" / "player"
RUST = ROOT / "apps" / "windows" / "src-tauri" / "src" / "platform.rs"


class ThemeLockTest(unittest.TestCase):
    def test_capability_declares_theme_switch(self):
        rust = RUST.read_text(encoding="utf-8")
        self.assertIn('"themeSwitch"', rust)
        # 各端都开：安卓也要能选手机专用主题包（mobileOnly 包在桌面端自己会藏）
        self.assertIn('"themeSwitch": true,', rust)
        js = (SRC / "18-platform.js").read_text(encoding="utf-8")
        self.assertIn("'themeSwitch'", js)
        # 浏览器/桌面默认开，否则网页版主题网格会被误锁
        self.assertIn("themeSwitch: true", js)

    def test_android_locks_builtin_but_allows_custom(self):
        theme = (SRC / "13-theme.js").read_text(encoding="utf-8")
        self.assertIn("const LOCKED_THEME = 'news';", theme)
        self.assertIn("function themeSwitchOff()", theme)
        self.assertIn("function lockedThemeAllows(id)", theme)
        # 自定义主题放行，随包主题包（也算内置）挡住
        self.assertIn("return id.indexOf('ct-') === 0 && id.indexOf('ct-pack-') !== 0;", theme)
        # 用户侧切换被挡；启动时强制落回固定内置主题
        self.assertIn("if (!lockedThemeAllows(id)) {\n    if (persist) return;\n    id = LOCKED_THEME;", theme)
        # 自定义主题层不能被清掉（手机端允许自建主题）
        self.assertNotIn("锁定主题的端不挂任何自定义层", theme)
        # 点「停用」要把开关一起关掉，不能停在「已启用但没有样式」
        self.assertIn("writeCustomTheme({ ...cfg, enabled: false, activeId: '' })", theme)
        # 普通编辑器和已存卡片两条停用路径都要关
        self.assertEqual(theme.count("enabled: false, activeId: ''"), 2)
        # 设置页/芯片保留，只在样式中隐藏其它内置主题
        self.assertNotIn("[data-settings-anchor=\"theme\"]", theme)
        self.assertNotIn("pane.hidden = true", theme)
        built = (SITE / "13-theme.js").read_text(encoding="utf-8")
        self.assertIn("const LOCKED_THEME = 'news';", built)

    def test_theme_not_carried_by_data_sync(self):
        bridge = (SRC / "10-desktop-bridge-tail.js").read_text(encoding="utf-8")
        # 导出：只有能切换主题的端才把 theme / customTheme 写进 JSON
        self.assertIn("if (cap('themeSwitch')) {\n      data.theme", bridge)
        self.assertIn("data.customTheme = readCustomTheme();", bridge)
        # 导入：安卓忽略同步文件里的 customTheme
        self.assertIn("if (cap('themeSwitch') && data.customTheme", bridge)
        built = (SITE / "10-desktop-bridge-tail.js").read_text(encoding="utf-8")
        self.assertIn("if (cap('themeSwitch')) {", built)

    def test_settings_keeps_theme_entry(self):
        nav = (SRC / "17-mobile-nav.js").read_text(encoding="utf-8")
        self.assertIn("data-quick=\"theme\"", nav)
        self.assertNotIn("cap('themeSwitch')", nav)
        css = (ROOT / "site" / "player-mobile.css").read_text(encoding="utf-8")
        # 只藏其它内置主题与主题包，整块外观与主题要留着
        self.assertIn('html[data-theme-locked="1"] .swatch[data-theme]:not([data-theme="news"])', css)
        self.assertIn('html[data-theme-locked="1"] [data-custom-builtin]', css)
        self.assertNotIn('html[data-theme-locked="1"] #pane-theme', css)


if __name__ == "__main__":
    unittest.main()
