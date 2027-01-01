"""Opt-in Library, Nexus inbox and Settings landing, on the same isolated AVD."""
import hashlib
import json
import re
import time

SCREENS = ("library", "nexus", "settings")
OBSERVED = ["open App Library", "open Nexus from Library", "open Settings from Library"]
PROFILE_LOOK_FIXTURE = "lagune-frame-revision-1"
BASELINE = ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"]


def source_head(shots):
    head = (shots / "source-head.txt").read_text().strip()
    if not re.fullmatch(r"[a-f0-9]{40}", head):
        raise RuntimeError("Missing exact verified screenshot source")
    return head


def same_run(visual, proof):
    return (
        proof.get("package") == visual.APP_ID and proof.get("actualEmulator") == visual.SERIAL
        and proof.get("offline") is True and proof.get("syntheticFixture") is True
        and proof.get("logicalDisplay") == [390, 800] and proof.get("pixelDisplay") == list(visual.PIXELS)
        and proof.get("observed") == BASELINE and proof.get("parityClaim") is False
    )


def labels(visible, required):
    values = {label for label, _, _ in visible}
    return all(label in values for label in required)


def wait_surface(visual, news, required):
    for attempt in range(12):
        if labels(news.app_visible(visual, visual.ui_xml()), required):
            return
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError("Required native surface not observed: " + ", ".join(required))


def visible_canvas(visual, xml):
    packages = {
        node.attrib.get("package") for node in visual.nodes(xml)
        if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"
    }
    return visual.APP_ID in packages and packages <= {visual.APP_ID, "android", "com.android.systemui"}


def library_top(visual, news):
    # Reuse actual AOSP fixture Library action. The prior Spotlight smoke may
    # leave its query after selecting Training. Reset only if observed.
    visual.expect_label("App-Bibliothek")
    news.tap_app_label(visual, "App-Bibliothek")
    _, value, clear = news.wait_library_field(visual, {"", "Training"})
    visual.insist(clear == bool(value), "App Library search reset state differs")
    if value:
        news.tap_app_label(visual, "App-Suche zurücksetzen")
        news.wait_library_field(visual, {""}, clear=False)
    if visual.stable_ime_visibility():
        visual.shell("input", "keyevent", "4")
        visual.stable_ime_visibility(expected=False)
    # Returning to the library may retain a scroll position. Only move within
    # its observed ScrollView, in bounded overlapping downward finger swipes.
    for attempt in range(5):
        xml = visual.ui_xml()
        if labels(news.app_visible(visual, xml), ("Alo-Apps", "Einstellungen", "Apps suchen")):
            return
        if attempt == 4:
            break
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        y = top + (bottom - top) // 4
        distance = min((bottom - top) // 3, 360)
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y + distance), "350")
        time.sleep(0.35)
    raise RuntimeError("Native Library heading, settings control and search not observed")


def capture_surfaces(visual, shots, news, permit):
    news.consume_news_preflight(visual, permit)
    proof = json.loads((shots / "native-actions.json").read_text())
    visual.insist(same_run(visual, proof), "Verified same-run Spotlight evidence required")
    head = source_head(shots)
    visual.wait_boot()
    visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
                  and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)),
                  "Expected installed offline isolated fixture")
    visual.insist("780x1600" in visual.shell("wm", "size") and "320" in visual.shell("wm", "density"),
                  "Unexpected native surface viewport")
    digests = {}

    def shot(name, required):
        visual.insist(not visual.stable_ime_visibility(), "IME must be hidden before surface capture")
        xml = visual.ui_xml()
        visual.insist(visible_canvas(visual, xml) and labels(news.app_visible(visual, xml), required),
                      "Expected isolated visible surface before capture")
        visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1",
                      "Emulator no longer offline")
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                      "Unexpected native surface PNG")
        (shots / f"native-surfaces-{name}.png").write_bytes(data)
        digests[name] = hashlib.sha256(data).hexdigest()

    library_top(visual, news)
    shot("library", ("Alo-Apps", "Apps suchen"))
    news.scroll_until(visual, lambda nodes: news.label_present(nodes, "Nexus öffnen"))
    news.tap_app_label(visual, "Nexus öffnen")
    # Actual fixture room and current native status; no send or read-marker
    # mutation (never enter a room, favorite, profile edit or privacy setting).
    nexus_labels = ("Chats", "Nexus · Cloud-Chats", "Nexus Chats durchsuchen", "Test-Lounge")
    wait_surface(visual, news, nexus_labels)
    shot("nexus", nexus_labels)

    library_top(visual, news)
    news.tap_app_label(visual, "Einstellungen")
    settings_labels = ("Alo Test", "Banner · im Konto gespeichert", "In Einstellungen suchen")
    wait_surface(visual, news, settings_labels)
    shot("settings", settings_labels)

    (shots / "native-surfaces-actions.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "package": visual.APP_ID, "sourceHead": head, "logicalDisplay": [390, 800],
        "pixelDisplay": list(visual.PIXELS), "observed": OBSERVED, "sha256": digests,
        "realAccount": False, "dataWrites": False, "providerRequests": 0, "parityClaim": False,
        "profileLookFixture": PROFILE_LOOK_FIXTURE,
    }, ensure_ascii=False, indent=2) + "\n")


def valid_evidence(visual, native, web, head, native_digests, web_digests):
    return (
        native.get("package") == visual.APP_ID and native.get("actualEmulator") == visual.SERIAL
        and native.get("offline") is True
        and native.get("logicalDisplay") == [390, 800] and native.get("pixelDisplay") == list(visual.PIXELS)
        and web.get("logicalViewport") == [390, 800] and web.get("pixelSize") == list(visual.PIXELS)
        and all(p.get("syntheticFixture") is True and p.get("realAccount") is False
                and p.get("dataWrites") is False and type(p.get("providerRequests")) is int
                and p["providerRequests"] == 0 and p.get("parityClaim") is False
                and p.get("sourceHead") == head and p.get("observed") == OBSERVED
                and p.get("profileLookFixture") == PROFILE_LOOK_FIXTURE
                for p in (native, web))
        and set(native_digests) == set(web_digests) == set(SCREENS)
        and native.get("sha256") == native_digests and web.get("sha256") == web_digests
    )


def compare_surfaces(visual, shots):
    digests = {"native": {}, "web": {}}
    for screen in SCREENS:
        for platform in digests:
            name = shots / f"{platform}-surfaces-{screen}.png"
            visual.insist(name.is_file(), "Missing surface screenshot: " + name.name)
            data = name.read_bytes()
            visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                          "Unexpected surface PNG: " + name.name)
            digests[platform][screen] = hashlib.sha256(data).hexdigest()
    native = json.loads((shots / "native-surfaces-actions.json").read_text())
    web = json.loads((shots / "web-surfaces-actions.json").read_text())
    visual.insist(valid_evidence(visual, native, web, source_head(shots), digests["native"], digests["web"]),
                  "App surface action or source evidence missing")
    (shots / "surfaces-comparison.json").write_text(json.dumps({
        "pairs": list(SCREENS), "sourceHead": source_head(shots),
        "logicalOuterViewport": [390, 800], "pixelSizeEach": list(visual.PIXELS),
        "meaning": "Real read-only navigation and landing screenshots from isolated fixtures. Native system bars consume viewport, matching synthetic cloud profile look was loaded read-only; other fixture state and feature capabilities differ. No pixel or full feature parity.",
        "samePrivateData": False, "profileLookFixture": PROFILE_LOOK_FIXTURE, "parityClaim": False,
    }, ensure_ascii=False, indent=2) + "\n")
