"""Pure tests for opt-in visual-smoke guards. No adb, Android or writes."""
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "native_visual_smoke", Path(__file__).with_name("native-visual-smoke.py")
)
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)


class MemoryFile:
    def __init__(self, name, data):
        self.name = name
        self.data = data

    def read_text(self):
        return self.data.decode()

    def read_bytes(self):
        return self.data


class MemoryRoot:
    def __init__(self, metadata, data):
        self.apk = MemoryFile(
            f"Alo-Emulator-{metadata['versionName']}-x86_64.apk", data
        )
        self.info = MemoryFile("build-info.json", json.dumps(metadata).encode())

    def __truediv__(self, name):
        assert name == self.info.name
        return self.info

    def glob(self, pattern):
        assert pattern == "*.apk"
        return [self.apk]


class VisualGuards(unittest.TestCase):
    def info(self):
        return {
            "package": visual.APP_ID,
            "abi": "x86_64",
            "offlineFixture": True,
            "productionRelease": False,
            "sourceCommit": "a" * 40,
            "versionName": "1.0.15-emulator.3",
            "versionCode": 40000003,
            "sha256": hashlib.sha256(b"synthetic test").hexdigest(),
        }

    def test_artifact_identity_and_digest(self):
        info = self.info()
        actual, apk = visual.metadata(MemoryRoot(info, b"synthetic test"))
        self.assertEqual(actual, info)
        self.assertEqual(apk.name, "Alo-Emulator-1.0.15-emulator.3-x86_64.apk")
        for key, value in [
            ("package", "app.lovable.nosypushup"),
            ("abi", "arm64-v8a"),
            ("offlineFixture", False),
            ("productionRelease", True),
            ("sourceCommit", "invalid"),
            ("versionName", "1.0.15"),
            ("versionCode", 15),
            ("sha256", "0" * 64),
        ]:
            with self.subTest(key=key):
                with self.assertRaises(RuntimeError):
                    visual.metadata(MemoryRoot({**info, key: value}, b"synthetic test"))

    def test_no_guessed_ui_target(self):
        data = b'<hierarchy><node content-desc="Spotlight" bounds="[10,20][50,60]" clickable="true"/><node text="Spotlight" bounds="[0,0][0,0]"/><node text="Not Spotlight" bounds="[0,0][100,100]"/><node text="Spotlight" bounds="[0,0][900,1700]"/><node text="Spotlight" visible-to-user="false" bounds="[100,100][200,200]"/></hierarchy>'
        found = visual.matching_nodes(data, "Spotlight")
        self.assertEqual(len(found), 1)
        self.assertEqual(visual.point(found[0]), (30, 40))
        self.assertEqual(visual.matching_nodes(data, "Spot"), [])

    def test_no_local_device_capture(self):
        with patch.dict(visual.os.environ, {"GITHUB_ACTIONS": "false"}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "no local device"):
                visual.capture(Path("unused"), Path("unused"))

    def test_png_guard(self):
        png = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 780, 1600)
        self.assertEqual(visual.png_size(png), visual.PIXELS)
        with self.assertRaises(RuntimeError):
            visual.png_size(b"not a PNG")


if __name__ == "__main__":
    unittest.main()
