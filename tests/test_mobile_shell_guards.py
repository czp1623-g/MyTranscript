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


class EntryPointMatchesCopyTests(unittest.TestCase):
    """空态文案 / 入口动作必须和界面上真实存在的按钮一致。

    这一类 bug 全都静默：空态写「在播客或单集页点「＋ 队列」」，可单集页那颗 chip
    叫「加入队列」、播客页行内叫「队列」，界面上根本没有「＋ 队列」；下载空态写
    「点「⤓ 整集下载」」，实际按钮叫「下载」。电台「添加 ›」调 radioOpen()，等于
    把本页重画一遍——没有添加界面、没有 toast，看着就是死键。只有真点一下才发现。
    """

    def test_empty_state_copy_names_real_buttons(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        for ghost in ("＋ 队列", "⤓ 整集下载", "⤓整集下载", "整集下载"):
            self.assertNotIn(ghost, body, f"空态文案写了界面上不存在的按钮「{ghost}」")
        self.assertIn("「加入队列」", body, "队列空态要指向单集页真实存在的「加入队列」")
        self.assertIn("在单集页点「下载」", body, "下载空态要指向单集页真实存在的「下载」")

    def test_radio_add_opens_a_real_sheet(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("function mtRadioAddSheet", body, "「添加 ›」要有自己的浮层，不能借 radioOpen 重画本页")
        self.assertIn("mtRadioAddSheet()", body, "「添加 ›」的委托要真的打开浮层")
        self.assertNotRegex(
            body, r"\[data-radio-add\][^}]{0,160}radioOpen\(",
            "「添加 ›」又调回 radioOpen() 了：那只是重开本页，点了像没反应",
        )

    def test_settings_pane_not_redirected_on_mobile(self):
        """手机端不能把 reader / study / models 静默改落到「插件」。

        桌面这么改是合理的（分组基本是空的，落过去引导开启插件），手机上 pane 里
        字号 / 行距 / 阅读宽度 / 接口配置都能用，改道就成了「点它却去了别处」。
        """
        study = strip_comments((ROOT / "src" / "player-js" / "08-study-ai.js").read_text(encoding="utf-8"))
        self.assertIn(
            "document.documentElement.dataset.ui !== 'mobile'", study,
            "openSettingsPane 的分组改道必须排除手机端",
        )
        shell = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("function mtPanePluginHint", shell, "手机端进这几个分组要给「需开插件」的说明条")
        self.assertIn("data-mt-pane=\"plugins\"", shell, "说明条要能直达插件分组")


    def test_settings_backbar_is_clickable_anywhere(self):
        """「‹ 返回设置列表」整条都能点。

        按钮是 inline-flex，只有文字那么宽；条带右侧是 padding 空白。设备实测点
        (180, 111) 命中的是 .settings-backbar 本身，`closest('[data-settings-back]')`
        为 null → 直接 return，用户以为返回键坏了。
        """
        nav = strip_comments((ROOT / "src" / "player-js" / "17-mobile-nav.js").read_text(encoding="utf-8"))
        self.assertIn("bar.onclick = () => setSettingsMode(page, '')", nav,
                      "返回条要整条可点，别再按 [data-settings-back] 判命中")
        css = (ROOT / "site" / "player-mobile.css").read_text(encoding="utf-8")
        rule = re.search(r"html\[data-ui=\"mobile\"\] \.settings-backbar button \{([^}]*)\}", css)
        self.assertIsNotNone(rule, "找不到 .settings-backbar button 的手机样式")
        self.assertRegex(rule.group(1), r"width\s*:\s*100%", "返回条按钮要撑满整条，点击范围才对得上视觉")


    def test_bookmarks_copy_names_the_reader_entry(self):
        """书签页在手机上唯一看得见的提示（两处空态）必须指向阅读页「⋯」。

        骨架里的 `.page-head .subtitle` 写的是「播放器里点 ☆ 收藏当前句」，
        但 `html[data-ui="mobile"]` 下整个 `.page-head` 是 display:none（设备实测
        0×0），所以那句话手机用户看不到；真正可见的是 paintBookmarksMobile 的
        空态，它们只能写手机上真有的入口。
        """
        shell = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("阅读页点右上「⋯」→「收藏当前句」", shell,
                      "书签空态要指向阅读页真实入口")
        self.assertIn("书签来自文字稿：阅读页点右上「⋯」", shell,
                      "文字稿模块关着时也要说清入口来源")


class EntryPointGoesSomewhereTests(unittest.TestCase):
    """「点了有反应」之外还要「反应对得上」。

    2026-12-06 全站扫描（近 300 次真触摸 + 命中校验）抓到的两类：
    ① 书签页 / 历史行是 `data-resume`，桌面只把播放器换成那一集、面板在侧栏里；
       手机没有侧栏，点完 hash 不变、屏幕上什么都没动 —— 看着就是死键。
    ② 「我的 · 历史」读 `app.played`（听完集合），历史页列的是 progress，真实设备上
       出现「历史 0」而历史页 4 条；书签页则在 subsOff 时一律显示「启用文字稿模块」，
       而角标写着「书签 1」—— 点进去像数据丢了。
    """

    def test_resume_rows_open_the_player_on_mobile(self):
        gestures = strip_comments(
            (ROOT / "src" / "player-js" / "16-mobile-gestures.js").read_text(encoding="utf-8")
        )
        self.assertIn("'[data-play-episode],[data-resume]'", gestures,
                      "手机点击层必须同时接 data-resume，否则书签卡 / 历史行点了没反应")

    def test_me_history_count_uses_the_history_source(self):
        shell = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("putCount('meHistoryCount', listened)", shell,
                      "「我的 · 历史」要用 progress 条数（历史页的数据源），不是 app.played")
        self.assertNotIn("Object.keys(app.played", shell,
                         "别再把 app.played（听完集合）当成历史条数")

    def test_bookmarks_list_beats_the_plugin_hint(self):
        shell = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertRegex(
            shell, r"host\.innerHTML\s*=\s*items\.length",
            "书签页要先看有没有数据：有书签就必须列卡，不能先判 subsOn 去显示「启用文字稿模块」",
        )


class ListeningModeMobileTests(unittest.TestCase):
    """收听模式 / 榜单空态 / 按压反馈 这一批的三类静默错。

    ① `#/listening` 在手机上根本没有手机绘制：applyRoute 里没有 listening 分支，
       页面上摆的还是桌面那五张卡（paint=0 mp=0）。
    ② 原型 modes() 的卡片里有一半设置这个 App 根本没有（屏幕常亮 / 蓝牙键映射 /
       播客封面动效），照抄就是「文案说的事界面做不到」；卡片高亮也不能新存一个键，
       否则老用户升级后要先迁移一遍。
    ③ 「简洁驾驶」的说明写着「隐藏正文、放大核心播放按钮」，可桌面那版 car-mode
       只改 .reader / .dock，手机上播放器是 .mt-pcover 另一套结构 —— 一点变化都没有。
    """

    CSS = ROOT / "site" / "player-mobile.css"

    def test_listening_has_a_mobile_paint(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("function paintListeningMobile", body, "收听模式要有手机绘制，不能直接摆桌面卡")
        self.assertIn("page === 'listening'", body, "applyRoute 的手机分发里要有 listening 分支")
        self.assertIn("'mtListeningBody'", body, "手机版正文要挂在 #mtListeningBody 上")
        css = self.CSS.read_text(encoding="utf-8")
        self.assertIn(
            '#page-listening.mt-native > .card { display: none !important',
            css, "桌面那几张设置卡在手机壳里要整块收起",
        )

    def test_mode_cards_only_package_real_settings(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        for ghost in ("屏幕常亮", "蓝牙键", "封面动效", "定时关闭整机"):
            self.assertNotIn(ghost, body, f"模式卡写了 App 没有的旋钮「{ghost}」")
        # 每张卡只打包真实存在的三项
        self.assertRegex(body, r"set:\s*\{\s*appearance:\s*'[^']+',\s*cont:\s*'[^']+',\s*sleep:\s*'[^']+'\s*\}",
                         "模式卡打包的必须只有界面 / 播完之后 / 睡眠定时三项")
        self.assertEqual(len(re.findall(r"set:\s*\{", body)), 4, "四张模式卡各要有一份 set")

    def test_mode_highlight_is_derived_not_stored(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("function mtListenModeNow", body, "卡片高亮要由 appearance/cont/睡眠 反推")
        for key in ("myt-listen-mode", "myt-mode", "myt-listen"):
            self.assertNotIn(key, body, f"不要为模式卡新存键（{key}）：新增持久化字段要登记版本、还要迁移")

    def test_car_mode_reaches_the_mobile_player(self):
        """简洁驾驶要在手机播放器上真生效，但**封面不许整块删掉**。

        `display:none` 之后「正在播放」页只剩标题，用户当场反馈「怎么把封面搞没了」，
        而且开车时也认不出是哪一集。正确做法是缩到 96 左右、芯片收起、播放键放大。
        """
        css = self.CSS.read_text(encoding="utf-8")
        for cls in (".mt-pc-art", ".mt-pc-chips", ".mt-pc-play"):
            self.assertRegex(
                css, r'html\[data-ui="mobile"\] body\.car-mode ' + re.escape(cls) + r' \{',
                f"简洁驾驶要在手机播放器上真的改到 {cls}，否则「界面」里说的和屏幕对不上",
            )
        self.assertNotRegex(
            css, r'body\.car-mode \.mt-pc-artbox \{ display: none',
            "简洁驾驶不能把封面整块藏掉：只剩标题像坏页，也认不出是哪一集",
        )
        box = re.search(r'body\.car-mode \.mt-pc-art \{\s*width:\s*(\d+)px', css)
        self.assertIsNotNone(box, "简洁驾驶下要有一个显式的封面尺寸")
        self.assertTrue(80 <= int(box.group(1)) <= 110, "简洁驾驶的封面要缩到 96 左右，不能又变回 236")

    def test_playlist_copy_points_at_a_button_that_exists(self):
        """「播放列表」空态写「在单集页点「＋ 列表」建一个」——手机上根本没有那颗按钮。

        桌面的 `＋ 列表` 是 `#page-episode .btn.ghost`，手机壳里单集页是另一套 chips
        （加入队列 / 加入列表 / 下载 / 收藏 / 分享），照抄桌面文案就是文案说的事界面上做不到。
        """
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("'加入列表</button>'", body.replace('"', "'"),
                      "单集页 chips 要有「加入列表」这颗真按钮")
        self.assertIn('data-list-episode', body,
                      "「加入列表」要挂 data-list-episode（10 层委托 → addToPlaylistDialog）")
        self.assertIn("在单集页点「加入列表」", body, "空态文案要指向这颗真按钮")
        self.assertNotIn("「＋ 列表」", body, "手机壳里没有「＋ 列表」，别再拿它当入口")

    def test_note_sheet_is_its_own_panel(self):
        """笔记页「+」要开自己画的面板，不能把桌面 #noteForm 顶上来。

        原来 `mt-note-open` 只是把桌面那份表单滑到屏幕上：实测标题输入框 top=-144、
        关联节目和正文全在视口外，只剩「保存笔记」露出来 —— 空态文案说「点右上「+」
        记一句」，点开根本写不了字。面板还必须默认选中当前节目，空态那句「会自动关联
        节目」才成立（原来 select 默认停在「不关联节目」，存下来的笔记 show 是空串）。
        """
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("'mtNoteSheet'", body, "笔记面板要有自己的容器 id")
        self.assertIn("mt-note-panel", body, "面板要有自己的字段区")
        self.assertIn("mtNoteShow", body, "面板里要有关联节目选择")
        self.assertIn("sub.key === curKey ? ' selected'", body, "关联节目要默认选当前这一集")
        self.assertNotIn("classList.toggle('mt-note-open'", body,
                         "别再靠 mt-note-open 把桌面表单顶上来：手机上标题和正文都在视口外")

    def test_press_feedback_exists_and_respects_reduced_motion(self):
        css = self.CSS.read_text(encoding="utf-8")
        self.assertRegex(
            css, r'html\[data-ui="mobile"\] button:active:not\(:disabled\)[^}]*transform: scale\(',
            "可点元素按下要有缩放回应（手机没有 hover）",
        )
        quiet = re.search(r"@media \(prefers-reduced-motion: reduce\) \{.*?transform: none !important", css, flags=re.S)
        self.assertIsNotNone(quiet, "按压动画必须在 prefers-reduced-motion 下关掉")

    def test_chart_empty_state_shows_the_same_local_rank(self):
        body = strip_comments(SHELL.read_text(encoding="utf-8"))
        self.assertIn("function mtLocalChartRows", body, "浮层没有榜单数据时要列与页面同一批 8 档")
        self.assertIn("mt-chart-subhead", body, "浮层里要有「下面是本站按集数排的…」小标题")
        self.assertNotIn("这个榜单还没有数据", body, "空态不能只说「还没有数据」而页面明明摆着 8 张卡")

    def test_playlist_play_skips_the_native_confirm(self):
        shell = strip_comments(SHELL.read_text(encoding="utf-8"))
        nav = strip_comments((ROOT / "src" / "player-js" / "05-transport-transcript-nav.js").read_text(encoding="utf-8"))
        self.assertIn("function playPlaylist(id, skipConfirm)", nav, "playPlaylist 要给手机一个不弹 confirm 的入口")
        self.assertIn("'playPlaylist')(plBtn.dataset.mtplplay, true)", shell, "手机点播放列表要走 skipConfirm")
        self.assertNotIn("data-play-playlist", shell,
                         "手机层别再用 data-play-playlist：那条委托会弹系统 confirm，卡住 WebView 的 JS 线程")


if __name__ == "__main__":
    unittest.main()
