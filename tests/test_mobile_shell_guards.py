"""手机壳的静态守卫：拦住「点了没反应但不报错」的那几类写法。

这些 bug 的共同点是**静默降级**——不抛异常、不报错、console 干净，
只有真去点一下才发现没反应。源代码字符串匹配拦不住「行为」，
但能拦住「指向不存在/被隐藏的节点」这种结构性错误，成本极低：

1. `$('audio')` —— audio 元素是 00-runtime 里 createElement 出来的，**不在 DOM**，
   `$` 恒为 null；配合 `if (audio && ...)` 的 null 守卫，整段逻辑会安静地不执行。
   真机表现就是「播放页所有按钮都无效」。
2. 播放页芯片 `click('dock*')` —— 那是桌面 dock 的按钮，手机端整块被 CSS 藏掉，
   `click()` 对隐藏元素完全合法、不报错，只是没人接。
3. 芯片画了但 `mtPcAction` 没有对应分支 —— 点了走空。
"""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[1]
SHELL = ROOT / "src" / "player-js" / "21-mobile-shell.js"
PARTS = sorted((ROOT / "src" / "player-js").glob("*.js"))


def strip_comments(text: str) -> str:
    """去掉注释再扫：这些错误的写法常常就写在「为什么不能这么写」的注释里。"""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    out = []
    quote = ""
    i = 0
    while i < len(text):
        ch = text[i]
        if quote:
            out.append(ch)
            if ch == "\\" and i + 1 < len(text):
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = ""
        elif ch in "'\"`":
            quote = ch
            out.append(ch)
        elif ch == "/" and i + 1 < len(text) and text[i + 1] == "/":
            while i < len(text) and text[i] != "\n":
                i += 1
            continue
        else:
            out.append(ch)
        i += 1
    return "".join(out)


class AudioElementGuardTests(unittest.TestCase):
    def test_no_dollar_lookup_of_audio(self):
        """audio 不在 DOM 里：`$('audio')` 恒为 null，必须用运行时导出的 audio。"""
        offenders = []
        for part in PARTS:
            body = strip_comments(part.read_text(encoding="utf-8"))
            for no, line in enumerate(body.splitlines(), 1):
                if re.search(r"""\$\(\s*['"]audio['"]\s*\)""", line):
                    offenders.append(f"{part.name}:{no}: {line.strip()}")
        self.assertEqual(offenders, [], "audio 不在 DOM 里，$('audio') 永远是 null：\n" + "\n".join(offenders))

    def test_mobile_shell_imports_runtime_audio(self):
        """手机壳如果要用 audio，只能从 00-runtime 拿。"""
        text = strip_comments(SHELL.read_text(encoding="utf-8"))
        if re.search(r"\baudio\s*[.)]|\baudio\s*&&", text):
            self.assertRegex(
                text,
                r"import\s*\{[^}]*\baudio\b[^}]*\}\s*from\s*'\./00-runtime\.js'",
                "21-mobile-shell.js 用了 audio，但没有从 00-runtime 导入它",
            )


class DockButtonGuardTests(unittest.TestCase):
    DOCK_BUTTONS = (
        "dockToolsBtn", "dockRateBtn", "dockLangBtn", "dockSleepBtn",
        "dockVolumeBtn", "dockMuteBtn", "dockSleepLabel",
    )

    def test_mobile_shell_never_clicks_desktop_dock(self):
        """桌面 dock 在手机端被 CSS 藏起来，click() 它只会空响。"""
        text = strip_comments(SHELL.read_text(encoding="utf-8"))
        offenders = []
        for name in self.DOCK_BUTTONS:
            for m in re.finditer(r"click\(\s*['\"]" + name + r"['\"]\s*\)", text):
                line = text.count("\n", 0, m.start()) + 1
                offenders.append(f"21-mobile-shell.js:{line}: click('{name}')")
        self.assertEqual(offenders, [], "手机端不能点桌面 dock 的按钮：\n" + "\n".join(offenders))


class PlayerChipWiringTests(unittest.TestCase):
    """每颗芯片都必须有 mtPcAction 的分支，否则点了走空。"""

    def _chip_keys(self, text):
        block = re.search(r"\[\['rate'.*?\]\]", text, re.S)
        self.assertIsNotNone(block, "播放页芯片清单（[['rate', ...]]）没找到")
        return re.findall(r"\['([a-z]+)'", block.group(0))

    def test_every_chip_has_a_branch(self):
        text = strip_comments(SHELL.read_text(encoding="utf-8"))
        keys = self._chip_keys(text)
        self.assertGreaterEqual(len(keys), 6, f"芯片清单太短：{keys}")
        action = re.search(r"function mtPcAction\(kind\)\s*\{(.*?)\n\}", text, re.S)
        self.assertIsNotNone(action, "mtPcAction 没找到")
        body = action.group(1)
        missing = [k for k in keys if f"'{k}'" not in body]
        self.assertEqual(missing, [], f"这些芯片在 mtPcAction 里没有分支，点了走空：{missing}")


class PlayerChipTouchTargetTests(unittest.TestCase):
    """芯片行在手机上必须能横向滚到每一颗，否则 8 颗里有几颗永远点不到。"""

    def test_chip_row_is_horizontally_scrollable(self):
        css = (ROOT / "site" / "player-mobile.css").read_text(encoding="utf-8")
        rules = re.findall(r"html\[data-ui=\"mobile\"\][^{]*\.mt-pc-chips[^{]*\{([^}]*)\}", css)
        self.assertTrue(rules, "找不到 .mt-pc-chips 的手机样式")
        joined = "\n".join(rules)
        self.assertRegex(joined, r"overflow-x\s*:\s*auto", "芯片行必须能横向滚动")


class RenderedButUnwiredTests(unittest.TestCase):
    """画出来的控件必须有消费方。

    第七轮清单里 8 个死键全是这个形态：状态变量有、渲染有、**就是没有监听**，
    点下去毫无反应又没有任何报错。这里只盯「渲染点存在 → 必须能找到读取方」，
    多一个词就多一道锁，成本几乎为零。
    """

    SHELL = ROOT / "src" / "player-js" / "21-mobile-shell.js"

    def test_chip_and_view_toggles_have_consumers(self):
        body = strip_comments(self.SHELL.read_text(encoding="utf-8"))
        for attr in ("data-libchip", "data-libview", "data-discchip"):
            self.assertIn(f"{attr}=", body, f"{attr} 的渲染点不见了，守卫本身要更新")
            self.assertGreaterEqual(
                body.count(f"'[{attr}]'"), 1,
                f"{attr} 只有渲染没有读取方（点了不会动，第七轮死键就是这个形态）",
            )

    def test_chapter_rows_are_real_buttons(self):
        body = strip_comments(self.SHELL.read_text(encoding="utf-8"))
        self.assertNotRegex(
            body, r"<div class=\\?\"mp-chap\\?\"",
            "章节行必须是 <button data-mtchap-start>，<div> 点不动（第七轮死键）",
        )
        self.assertIn("data-mtchap-start", body, "章节行必须带起始秒，seek 才有依据")

    def test_stats_days_are_buttons(self):
        body = strip_comments(self.SHELL.read_text(encoding="utf-8"))
        self.assertIn('data-stday="', body, "统计柱子必须是可点按钮，并带当天时间戳")
        self.assertIn("function mtStatsDay", body, "点柱子的处理器不见了")


class ShellNotificationGuardTests(unittest.TestCase):
    """壳（Tauri）里不能碰 Web Notification API。

    安卓 WebView 把 window.Notification 接到 Tauri 的 notification 插件上，读一次
    `Notification.permission` 就会 invoke `is_permission_granted`。能力清单只放行了
    「查权限 / 申请权限」两项，`new Notification(...)` 仍然被拒，而插件内部是
    `await invoke(...)`，拒绝就变成一条**无人处理的 rejection**：界面毫无反应，
    只有 CDP 里看得见。真通知走 Rust 的 `notify` 命令（host().notify），不经 ACL。
    """

    BRIDGE = ROOT / "src" / "player-js" / "10-desktop-bridge-tail.js"

    def test_web_notification_only_outside_shell(self):
        body = strip_comments(self.BRIDGE.read_text(encoding="utf-8"))
        lines = body.splitlines()
        self.assertIn("canWebNotify", body, "桌面桥应该有 canWebNotify 这一道闸")
        offenders = []
        for no, line in enumerate(lines, 1):
            if not re.search(r"""['"]Notification['"]\s+in\s+window""", line):
                continue
            if "canWebNotify =" in line:  # 定义这一行本身
                continue
            offenders.append(f"{no}: {line.strip()}")
        self.assertEqual(
            offenders, [],
            "壳里直接用 'Notification' in window 会走到 Tauri 插件的 shim，改成 canWebNotify()：" + "; ".join(offenders),
        )
        # 碰 Notification 的那几行，前面 6 行内必须有 canWebNotify() 这道闸
        unguarded = []
        for no, line in enumerate(lines):
            if not re.search(r"Notification\.permission|new\s+Notification\s*\(", line):
                continue
            window = "\n".join(lines[max(0, no - 6):no + 1])
            if "canWebNotify()" not in window:
                unguarded.append(f"{no + 1}: {line.strip()}")
        self.assertEqual(unguarded, [], "这些地方碰 Notification 前没走 canWebNotify()：" + "; ".join(unguarded))


class SwipeLayerGoneTests(unittest.TestCase):
    """左滑删除层整段删掉了，别再偷偷长回来。

    它只认 `.ep-row, .me-row`，手机壳的行是 `.mp-lrow / .mp-ncard / .mp-qrow`，一个都命中不了；
    动作按钮 `[data-bookmark-remove]` / `[data-dl-remove]` 全仓库也没有渲染方。留着就是死代码：
    看着能左滑，滑了没反应，还让人以为下载/书签页有删除入口。
    """

    GESTURES = ROOT / "src" / "player-js" / "16-mobile-gestures.js"

    def test_no_left_swipe_layer(self):
        body = strip_comments(self.GESTURES.read_text(encoding="utf-8"))
        for token in ("SWIPE_ACTIONS", "mt-swipe-act", "mt-swiping", "swipeGuard"):
            self.assertNotIn(token, body, f"左滑层已删（{token}），要恢复得先把手机行类接上、并给动作按钮找渲染方")
        self.assertNotRegex(body, r"closest\(\s*['\"]\.ep-row", "16 不该再按桌面行类做手势")

    def test_no_vertical_pointer_gesture(self):
        """竖向手势用 pointerup 收尾是行不通的：一滚动浏览器就发 pointercancel。

        真机实测 up-swipe 从底栏起手、down-swipe 从顶栏起手，两次都是
        `down=1 / move=1 / cancel=1 / up=0`——手势代码看着齐全，永远等不到 pointerup。
        要恢复只能换成 touchmove + `passive:false` 自己 preventDefault，别再用 pointerup。
        """
        body = strip_comments(self.GESTURES.read_text(encoding="utf-8"))
        self.assertNotRegex(
            body, r"addEventListener\(\s*['\"]pointerup['\"]",
            "pointerup 收不了竖向手势（滚动会先发 pointercancel），要恢复请改成 touch 事件 + preventDefault",
        )
        self.assertNotIn("pointercancel", body, "竖向手势已删，pointercancel 的清理逻辑也该一起走")

    def test_swipe_action_attrs_have_no_dead_selectors(self):
        """没有渲染方的动作选择器不许留着当幌子。"""
        dead = ("data-bookmark-remove", "data-dl-remove")
        offenders = []
        for part in PARTS:
            body = strip_comments(part.read_text(encoding="utf-8"))
            for token in dead:
                if token in body:
                    offenders.append(f"{part.name}: {token}")
        self.assertEqual(offenders, [], "这些属性没有任何渲染方，别在代码里引用：" + "; ".join(offenders))


if __name__ == "__main__":
    unittest.main()
