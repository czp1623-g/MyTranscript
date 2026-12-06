import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import patch_android  # noqa: E402


class PatchAndroidTest(unittest.TestCase):
    def test_keep_block_updates_even_when_marker_exists(self):
        """新增 JNI 桥类后旧 keep 块必须被整段替换，否则 release 会被 R8 改名。"""
        old = (
            "# myt:android-bridge\n"
            "# JNI 按类名/方法名直接查这些符号，R8 不能改名或裁掉。\n"
            "-keep class com.myt.transcript.desktop.ImportBridge { *; }\n"
            "-keep class com.myt.transcript.desktop.TranscribeService { *; }\n"
            "-keepclasseswithmembernames class com.myt.transcript.desktop.** { native <methods>; }\n"
        )
        once = patch_android.patch_proguard(old)
        self.assertIn("MediaBridge", once)
        self.assertIn("MediaActionReceiver", once)
        self.assertEqual(patch_android.patch_proguard(once), once, "keep 块替换必须幂等")
        self.assertEqual(once.count("-keep class com.myt.transcript.desktop.ImportBridge"), 1)

    def test_keep_block_appends_when_missing(self):
        once = patch_android.patch_proguard("")
        self.assertIn("-keep class com.myt.transcript.desktop.MediaBridge { *; }", once)
        self.assertEqual(patch_android.patch_proguard(once), once)

    def test_overlay_lists_media_bridge(self):
        self.assertIn("MediaBridge.kt", patch_android.KOTLIN_FILES)
        self.assertIn("MediaActionReceiver.kt", patch_android.KOTLIN_FILES)


if __name__ == "__main__":
    unittest.main()
