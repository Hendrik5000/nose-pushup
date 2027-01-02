"""Verify actual production APK metadata and Android XML, not just generated config."""
import re
from zipfile import ZipFile

APP_ID = "app.lovable.nosypushup"
ROUTES = ("mira", "nexus", "training", "tools")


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


def check_shortcut_manifest(xml):
    declarations = [
        item for item in blocks(xml, "meta-data")
        if strings(item, "name") == ["android.app.shortcuts"]
    ]
    assert len(declarations) == 1, "Exactly one launcher shortcut declaration required"
    owners = [
        item for item in blocks(xml, "activity")
        if declarations[0] in item
    ]
    assert len(owners) == 1, "Shortcut metadata must belong to an activity"
    owner = owners[0]
    assert strings(owner, "name")[0] in (".MainActivity", APP_ID + ".MainActivity")
    assert "android.intent.action.MAIN" in owner and "android.intent.category.LAUNCHER" in owner
    refs = re.findall(r"android:resource(?:\([^)]*\))?=@(0x[0-9a-fA-F]+)", declarations[0])
    assert len(refs) == 1 and int(refs[0], 16), "Shortcut resource not linked"
    return int(refs[0], 16)


def check_shortcut_xml(xml):
    shortcuts = list(blocks(xml, "shortcut"))
    assert len(shortcuts) == len(ROUTES), "Exactly four launcher shortcuts expected"
    for shortcut, route in zip(shortcuts, ROUTES):
        assert strings(shortcut, "shortcutId") == ["alo_" + route]
        assert len(list(blocks(shortcut, "intent"))) == 1
        assert strings(shortcut, "action") == ["android.intent.action.VIEW"]
        assert strings(shortcut, "targetPackage") == [APP_ID]
        assert strings(shortcut, "targetClass") == [APP_ID + ".MainActivity"]
        assert strings(shortcut, "data") == [APP_ID + "://shortcut/" + route]
        assert "E: extra" not in shortcut and "E: capability" not in shortcut
        assert re.search(r"android:shortcutShortLabel(?:\([^)]*\))?=@0x[0-9a-fA-F]+", shortcut)
        assert re.search(r"android:shortcutLongLabel(?:\([^)]*\))?=@0x[0-9a-fA-F]+", shortcut)
        assert re.search(r"android:icon(?:\([^)]*\))?=@0x[0-9a-fA-F]+", shortcut)


def contains(data, value):
    return value.encode() in data or value.encode("utf-16le") in data


def pick_shortcut_resource(archive):
    # AAPT2 can shorten APK resource file names. Identify the compiled XML by
    # all four exact stable URI strings, then inspect its decoded structure.
    candidates = []
    for name in archive.namelist():
        if not name.startswith("res/") or not name.endswith(".xml"):
            continue
        data = archive.read(name)
        if all(contains(data, APP_ID + "://shortcut/" + route) for route in ROUTES):
            candidates.append(name)
    assert len(candidates) == 1, "Expected exactly one compiled shortcut XML"
    return candidates[0]


def check_shortcut_aab(archive):
    data = archive.read("base/res/xml/alo_shortcuts.xml")
    for route in ROUTES:
        assert contains(data, APP_ID + "://shortcut/" + route)
        assert contains(data, "alo_" + route)


def verify_launcher_shortcuts(aapt, apk, aab, manifest):
    import subprocess
    resource_id = check_shortcut_manifest(manifest)
    with ZipFile(apk) as archive:
        resource = pick_shortcut_resource(archive)
    with ZipFile(aab) as archive:
        check_shortcut_aab(archive)
    resource_dump = subprocess.check_output(
        [str(aapt), "dump", "--values", "resources", str(apk)], text=True,
    )
    # The compiled resource table must associate the manifest ID with the
    # original logical resource name. AAPT may also repeat the resource as
    # a spec and a concrete configuration, so match either representation.
    linked = [
        int(match, 16) for match in re.findall(
            r"\bresource\s+(0x[0-9a-fA-F]+)\s+[^\s]*:xml/alo_shortcuts(?:[:\s]|$)",
            resource_dump,
        )
    ]
    assert linked and set(linked) == {resource_id}, "Manifest does not point to the launcher shortcut resource"
    decoded = subprocess.check_output(
        [str(aapt), "dump", "xmltree", str(apk), resource], text=True,
    )
    check_shortcut_xml(decoded)
    print("Actual Android launcher shortcut metadata, compiled APK XML and AAB resource verified")
