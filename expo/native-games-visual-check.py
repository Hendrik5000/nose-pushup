"""Synthetic guard checks only. Actual device interaction belongs to manual smoke."""
import importlib.util
import pathlib
import sys
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch


def load(file, name):
    spec = importlib.util.spec_from_file_location(name, pathlib.Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


games = load("native-games-visual.py", "games")
visual = load("native-visual-smoke.py", "visual")
HEAD = "a" * 40


def fixture():
    digests = {name: name + "-hash" for name in games.SCREENS}
    common = {"syntheticFixture":True,"realAccount":False,"sourceHead":HEAD,"parityClaim":False,"providerRequests":0}
    native = {**common,"package":visual.APP_ID,"actualEmulator":visual.SERIAL,"offline":True,"syntheticGameProgressWrites":True,"logicalDisplay":[390,800],"pixelDisplay":list(visual.PIXELS),"observed":games.OBSERVED,"sha256":digests}
    web = {**common,"logicalViewport":[390,800],"pixelSize":list(visual.PIXELS),"observed":games.WEB_OBSERVED,"sha256":"web-hash"}
    return native, web, digests


class GameGuards(unittest.TestCase):
    def test_exact_unique_enabled_control(self):
        node = ET.Element("node", {"enabled":"true","clickable":"true"})
        other = ET.Element("node", {"enabled":"true","clickable":"true"})
        rows = [("e2 Weiß Bauer", 550, node)]
        self.assertEqual(games.unique(rows, "e2 Weiß Bauer"), ("e2 Weiß Bauer",node))
        self.assertIsNotNone(games.unique(rows + rows, "e2 Weiß Bauer"))
        self.assertIsNone(games.unique(rows + [("e2 Weiß Bauer", 800, other)], "e2 Weiß Bauer"))
        self.assertIsNone(games.unique(rows, "e2"))
        node.set("enabled","false")
        self.assertIsNone(games.unique(rows, "e2 Weiß Bauer"))
        node.set("enabled","true")
        node.set("clickable","false")
        self.assertIsNone(games.unique(rows, "e2 Weiß Bauer"))
        self.assertIsNotNone(games.unique(rows, "e2 Weiß Bauer",clickable=False))

    def test_chess_status_is_combined_with_move_count(self):
        node = ET.Element("node")
        rows = [("Weiß am Zug · 0 Halbzüge", 100, node)]
        self.assertTrue(games.chess_status(rows, "Weiß", 0))
        self.assertFalse(games.chess_status(rows, "Weiß", 1))
        self.assertFalse(games.chess_status([("Weiß am Zug", 100, node)], "Weiß", 0))
        self.assertTrue(games.chess_status([("Schwarz am Zug · 1 Halbzug", 100, node)], "Schwarz", 1))

    def test_only_exact_synthetic_actions_and_hashes_accepted(self):
        native,web,digests=fixture()
        def verify(a,b,d=digests,w="web-hash"):
            return games.valid_evidence(visual,a,b,HEAD,d,w)
        self.assertTrue(verify(native,web))
        for key,value in (("realAccount",True),("parityClaim",True),("syntheticGameProgressWrites",False),("providerRequests",False),("offline",False),("actualEmulator","device"),("sourceHead","b"*40),("observed",games.OBSERVED[:-1]),("sha256",{})):
            self.assertFalse(verify({**native,key:value},web),key)
        for key,value in (("realAccount",True),("providerRequests",1),("observed",["open Web Games catalog"]),("parityClaim",True),("sha256","other")):
            self.assertFalse(verify(native,{**web,key:value}),key)
        self.assertFalse(verify(native,web,{k:v for k,v in digests.items() if k!="chess"}))
        self.assertFalse(verify(native,web,w="changed"))

    def test_optional_game_capture_refuses_verify_or_other_area(self):
        for args in (
            ["verify","apk","tools","--include-games"],
            ["capture","apk","shots","--include-games","--include-news"],
            ["capture","apk","shots","--include-games","--include-mira-metric"],
            ["capture","apk","shots","--include-games","--include-app-surfaces"],
            ["capture","apk","shots","--include-games","--include-mira-read-aloud"],
        ):
            with patch.object(sys,"argv",["native-visual-smoke.py",*args]), self.assertRaises(SystemExit) as failure:
                visual.main()
            self.assertEqual(failure.exception.code,2)


if __name__ == "__main__":
    unittest.main()
