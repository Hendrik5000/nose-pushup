"""Check actual Android Quick Settings service and monochrome Mira resource."""
from pathlib import Path
from zipfile import ZipFile
import re
import runpy
import subprocess

helpers = runpy.run_path(str(Path(__file__).with_name("verify-home-widget.py")))
blocks, strings, resource_entry = (helpers[key] for key in ("blocks", "strings", "resource_entry"))
APP_ID = "app.lovable.nosypushup"
CLASS = "AloMiraQuickTile"
PERMISSION = "android.permission.BIND_QUICK_SETTINGS_TILE"
ACTION = "android.service.quicksettings.action.QS_TILE"
BODY = "M11.8 3.6c6.1 0 8.9 2.6 8.9 8.7s-2.8 8.7-8.9 8.7-8.9-2.6-8.9-8.7 2.8-8.7 8.9-8.7Z"
SPARK = "M19.4 1.1c.5 2.4 1.4 3.3 3.8 3.8-2.4.5-3.3 1.4-3.8 3.8-.5-2.4-1.4-3.3-3.8-3.8 2.4-.5 3.3-1.4 3.8-3.8Z"


def refs(xml, attr):
    return [int(value, 16) for value in re.findall(
        r"android:" + attr + r"(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", xml)]


def check_tile_manifest(manifest):
    services = [s for s in blocks(manifest, "service")
                if strings(s, "name")[0:1] in (["." + CLASS], [APP_ID + "." + CLASS])]
    assert len(services) == 1
    service = services[0]
    assert strings(service, "permission") == [PERMISSION], "Quick tile must be signature-permission protected"
    exported = re.findall(r"android:exported(?:\([^)]*\))?=\(type 0x12\)(0x[0-9a-fA-F]+)", service)
    assert len(exported) == 1 and int(exported[0], 16) != 0
    filters = list(blocks(service, "intent-filter"))
    assert len(filters) == 1 and strings(filters[0], "name") == [ACTION]
    assert "E: category" not in filters[0] and "E: data" not in filters[0]
    assert not list(blocks(service, "meta-data")), "No active/background tile mode"
    icon, label = refs(service, "icon"), refs(service, "label")
    assert len(icon) == len(label) == 1 and icon[0] and label[0]
    return icon[0], label[0]


def has_bytes(data, value):
    return value.encode() in data or value.encode("utf-16le") in data


def verify_quick_tile(aapt, apk, aab, manifest):
    icon, label = check_tile_manifest(manifest)
    dump = subprocess.check_output([str(aapt), "dump", "--values", "resources", str(apk)], text=True)
    assert resource_entry(dump, "drawable", "alo_mira_tile_icon") == icon
    assert resource_entry(dump, "string", "alo_mira_tile_label") == label
    with ZipFile(apk) as archive:
        vectors = [archive.read(f) for f in archive.namelist() if f.startswith("res/") and f.endswith(".xml")]
        # Shared mark: tile and launcher both use the same body/spark.
        assert sum(has_bytes(v, BODY) and has_bytes(v, SPARK) for v in vectors) >= 2
        assert any(has_bytes(archive.read(f), CLASS) for f in archive.namelist() if f.endswith(".dex"))
    with ZipFile(aab) as archive:
        for path in ("base/res/drawable/alo_mira_tile_icon.xml", "base/res/drawable/alo_shortcut_mira.xml"):
            icon_data = archive.read(path)
            assert has_bytes(icon_data, BODY) and has_bytes(icon_data, SPARK)
        assert any(has_bytes(archive.read(f), CLASS) for f in archive.namelist() if f.endswith(".dex"))
    print("Actual permission-protected Quick Settings tile and shared Mira APK/AAB vector resources verified")
