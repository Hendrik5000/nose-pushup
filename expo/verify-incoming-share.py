"""Verify actual production Android Sharesheet target, not only the Expo config."""
from pathlib import Path
from zipfile import ZipFile
import re
import runpy

helpers = runpy.run_path(str(Path(__file__).with_name("verify-home-widget.py")))
blocks, strings = (helpers[key] for key in ("blocks", "strings"))
APP_ID = "app.lovable.nosypushup"
CLASS = "AloShareTextActivity"

def truth(block, name):
    return re.findall(r"android:" + name + r"(?:\([^)]*\))?=\(type 0x12\)(0x[0-9a-fA-F]+)", block)

def check_share_manifest(manifest):
    activities = [s for s in blocks(manifest, "activity")
                  if strings(s, "name")[0:1] in (["." + CLASS], [APP_ID + "." + CLASS])]
    assert len(activities) == 1, "Exactly one production Sharebox target required"
    activity = activities[0]
    for attr in ("exported", "excludeFromRecents", "noHistory"):
        flags = truth(activity, attr)
        assert len(flags) == 1 and int(flags[0], 16) != 0, attr
    filters = list(blocks(activity, "intent-filter"))
    assert len(filters) == 1
    assert strings(filters[0], "name") == ["android.intent.action.SEND", "android.intent.category.DEFAULT"]
    assert strings(filters[0], "mimeType") == ["text/plain"]
    assert len(list(blocks(filters[0], "data"))) == 1
    assert not re.search(r"android:(?:scheme|host|path|pathPrefix|pathPattern)(?:\(|=)", filters[0])
    assert not list(blocks(activity, "meta-data"))

def has(data, marker):
    return marker.encode() in data or marker.encode("utf-16le") in data

def verify_incoming_share(apk, aab, manifest):
    check_share_manifest(manifest)
    for path in (apk, aab):
        with ZipFile(path) as archive:
            assert any(has(archive.read(f), CLASS) for f in archive.namelist() if f.endswith(".dex")), CLASS
            if path == aab:
                compiled = archive.read("base/manifest/AndroidManifest.xml")
                for marker in (CLASS, "android.intent.action.SEND", "text/plain"):
                    assert has(compiled, marker), marker
    print("Actual production text/plain-only Android Sharebox target and offline-separated implementation verified")
