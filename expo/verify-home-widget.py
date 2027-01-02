"""Verify actual production widget receiver, provider resource, and APK/AAB contents."""
import re
import subprocess
from zipfile import ZipFile

APP_ID = "app.lovable.nosypushup"
CLASS = "AloQuickAccessWidget"
META = "android.appwidget.provider"
ACTION = "android.appwidget.action.APPWIDGET_UPDATE"


def blocks(xml, tag):
    lines = xml.splitlines()
    for i, line in enumerate(lines):
        match = re.match(r"^(\s*)E:\s+" + re.escape(tag) + r"(?:\s|$)", line)
        if not match:
            continue
        indent = len(match.group(1))
        child = []
        for item in lines[i + 1:]:
            if item.strip() and len(item) - len(item.lstrip()) <= indent:
                break
            child.append(item)
        yield "\n".join(child)


def strings(xml, attr):
    return re.findall(r'\bandroid:' + re.escape(attr) + r'(?:\([^)]*\))?="([^"]*)"', xml)


def check_widget_manifest(manifest):
    receivers = [r for r in blocks(manifest, "receiver")
                 if strings(r, "name")[0:1] in (["." + CLASS], [APP_ID + "." + CLASS])]
    assert len(receivers) == 1, "Exactly one native widget receiver required"
    receiver = receivers[0]
    exported = re.findall(r"android:exported(?:\([^)]*\))?=\(type 0x12\)(0x[0-9a-fA-F]+)", receiver)
    assert exported and len(exported) == 1 and int(exported[0], 16) == 0, "Widget receiver must not be exported"
    filters = list(blocks(receiver, "intent-filter"))
    assert len(filters) == 1 and strings(filters[0], "name") == [ACTION]
    assert "E: category" not in filters[0] and "E: data" not in filters[0]
    metadata = list(blocks(receiver, "meta-data"))
    assert len(metadata) == 1 and strings(metadata[0], "name") == [META]
    refs = re.findall(r"android:resource(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", metadata[0])
    assert len(refs) == 1 and int(refs[0], 16), "Widget provider resource not linked"
    return int(refs[0], 16)


def numeric(xml, name):
    return [int(value, 16) for value in re.findall(
        r"android:" + re.escape(name) + r"(?:\([^)]*\))?=\(type 0x(?:10|11)\)(0x[0-9a-fA-F]+)", xml
    )]


def check_provider(xml):
    assert re.search(r"^\s*E: appwidget-provider(?:\s|$)", xml, re.M)
    assert numeric(xml, "updatePeriodMillis") == [0], "Widget must not perform periodic background updates"
    assert numeric(xml, "widgetCategory") == [1], "Widget is home-screen only"
    assert not strings(xml, "configure"), "No external widget configuration activity"
    layout = re.findall(r"android:initialLayout(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", xml)
    assert len(layout) == 1 and int(layout[0], 16)
    return int(layout[0], 16)


def resource_entry(dump, kind, name):
    # AAPT2 can shorten the physical file path; the resource table retains its logical name.
    matches = list(re.finditer(
        r"\bresource\s+(0x[0-9a-fA-F]+)\s+[^\s]*:" + kind + "/" + name + r"(?:[:\s]|$)", dump
    ))
    assert matches, "Missing compiled " + kind + "/" + name
    ids = {int(m.group(1), 16) for m in matches}
    assert len(ids) == 1
    return ids.pop()


def has_bytes(data, value):
    return value.encode() in data or value.encode("utf-16le") in data


def pick_xml(archive, tags):
    matches=[]
    for path in archive.namelist():
        if not path.startswith("res/") or not path.endswith(".xml"):
            continue
        data=archive.read(path)
        if all(has_bytes(data, tag) for tag in tags):
            matches.append(path)
    return matches


def verify_widget(aapt, apk, aab, manifest):
    expected = check_widget_manifest(manifest)
    dump = subprocess.check_output([str(aapt), "dump", "--values", "resources", str(apk)], text=True)
    assert resource_entry(dump, "xml", "alo_quick_access_widget") == expected
    layout = resource_entry(dump, "layout", "alo_quick_access_widget")
    ids = [resource_entry(dump, "id", "alo_widget_" + route) for route in ("mira", "nexus", "training", "tools")]
    assert len(set(ids)) == 4
    with ZipFile(apk) as archive:
        candidates = pick_xml(archive, ("appwidget-provider", "updatePeriodMillis", "initialLayout"))
        matching=[]
        for path in candidates:
            parsed=subprocess.check_output([str(aapt), "dump", "xmltree", str(apk), path], text=True)
            refs=re.findall(r"android:initialLayout(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", parsed)
            if refs == [hex(layout)]:
                matching.append(parsed)
        assert len(matching) == 1, "Expected exactly one compiled Alo widget provider"
        assert check_provider(matching[0]) == layout
        layouts=[]
        for path in archive.namelist():
            if not path.startswith("res/") or not path.endswith(".xml"):
                continue
            data=archive.read(path)
            if not all(has_bytes(data, tag) for tag in ("LinearLayout", "TextView")):
                continue
            if not all(identifier.to_bytes(4, "little") in data for identifier in ids):
                continue
            parsed=subprocess.check_output([str(aapt), "dump", "xmltree", str(apk), path], text=True)
            controls=[int(value,16) for control in blocks(parsed,"TextView")
                      for value in re.findall(r"android:id(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", control)]
            if set(controls)==set(ids) and len(controls)==4:
                layouts.append(parsed)
        assert len(layouts)==1, "Four actual native widget controls required"
        dex = [archive.read(f) for f in archive.namelist() if f.endswith(".dex")]
        assert any(has_bytes(d, CLASS) for d in dex), "Missing widget implementation"
    with ZipFile(aab) as archive:
        for path in ("base/res/xml/alo_quick_access_widget.xml", "base/res/layout/alo_quick_access_widget.xml"):
            assert archive.read(path), "Missing widget resource in AAB"
        dex = [archive.read(f) for f in archive.namelist() if f.endswith(".dex")]
        assert any(has_bytes(d, CLASS) for d in dex), "Missing AAB widget implementation"
    print("Actual native home-screen widget manifest, compiled provider and four IDs, APK and AAB verified")
