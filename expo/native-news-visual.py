"""Optional News visual capture helper: use only after verified isolated Spotlight capture."""
import json
import re
import time

SCREENS = ("landing", "active", "calendar")
TITLE = re.compile(r"(?:Silvester|Ostern|Weihnachten|Valentinswoche|Alo-Community-Woche|Alo-Sommerfest|Halloween) 20\d{2}")
DATE = r"\d{1,2}\. (?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)"
RANGE = re.compile(DATE + r" – " + DATE)
NO_EVENT = "Momentan läuft kein Feiertags-Event."
HERO = "Was möchtest du wissen?"
DISCLAIMER = "Artikel erstellen ist in dieser Android-Version noch nicht verfügbar. Kein KI-Aufruf."


def normalized(value):
    return " ".join((value or "").split())


def app_visible(visual, xml):
    result = []
    for node in visual.nodes(xml):
        if node.attrib.get("package") != visual.APP_ID or node.attrib.get("visible-to-user") == "false":
            continue
        point = visual.point(node)
        if point is None:
            continue
        for label in {normalized(node.attrib.get("text")), normalized(node.attrib.get("content-desc"))} - {""}:
            result.append((label, point[1], node))
    return result


def active_event(visible):
    """Only collect public, registered event labels and ranges observed in the viewport."""
    if any(label == NO_EVENT for label, _, _ in visible):
        return {"title": None, "range": None}
    ranges = [(label[len("Jetzt aktiv · "):], y) for label, y, _ in visible
              if label.startswith("Jetzt aktiv · ") and RANGE.fullmatch(label[len("Jetzt aktiv · "):])]
    if len(ranges) != 1:
        return None
    date_range, y = ranges[0]
    titles = [(label, pos) for label, pos, _ in visible
              if TITLE.fullmatch(label) and y < pos <= y + 180]
    if len(titles) != 1:
        return None
    return {"title": titles[0][0], "range": date_range}


def calendar_header(visual, visible):
    # React Native exposes the control through its accessible button node.
    # A non-clickable text descendant is not an independent button.
    matches = {id(node): node for label, _, node in visible
               if label == "Event-Kalender" and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") != "false"}
    visual.insist(len(matches) == 1, "Expected one enabled clickable Event-Kalender control")
    return next(iter(matches.values()))


def first_calendar_event(visible):
    headings = {id(node): (y, node) for label, y, node in visible
                if label == "Event-Kalender" and node.attrib.get("clickable") == "true"
                and node.attrib.get("enabled") != "false"}
    if len(headings) != 1:
        return None
    heading, node = next(iter(headings.values()))
    if node.attrib.get("expanded") == "false":
        return None
    titles = sorted((y, label) for label, y, _ in visible
                    if TITLE.fullmatch(label) and heading < y)
    # First row must be adjacent to the still-visible header. Never accept a
    # later calendar row, an active card above it, or a distant archive title.
    if not titles or titles[0][0] > heading + 180:
        return None
    y, title = titles[0]
    dates = sorted((pos, label) for label, pos, _ in visible
                   if RANGE.fullmatch(label) and y < pos <= y + 100)
    if not dates or (len(titles) > 1 and dates[0][0] >= titles[1][0]):
        return None
    return {"title": title, "range": dates[0][1]}


def open_calendar_first_event(visual):
    scroll_until(visual, lambda nodes: label_present(nodes, "Event-Kalender"))
    # Before tapping, reserve room for the first row while the verified
    # collapsed control remains in view. Never scroll blindly after tapping:
    # previous evidence showed the run scrolling past the calendar to updates.
    for attempt in range(3):
        xml = visual.ui_xml()
        visible = app_visible(visual, xml)
        header = calendar_header(visual, visible)
        left, top, right, bottom = scroll_bounds(visual, xml)
        hl, ht, hr, hb = map(int, re.findall(r"\d+", header.attrib["bounds"]))
        visual.insist(left <= hl < hr <= right and top <= ht < hb <= bottom,
                      "Calendar button must be inside the observed scroll area")
        visual.insist(header.attrib.get("expanded") != "true"
                      and first_calendar_event(visible) is None,
                      "Expected collapsed calendar before opening")
        if bottom - hb >= 240:
            x, y = visual.point(header)
            visual.shell("input", "tap", str(x), str(y))
            break
        # A short overlapping move is allowed only with room above the header
        # so the control remains observable. Read back before another action.
        distance = min(180, 240 - (bottom - hb) + 32)
        visual.insist(attempt < 2 and ht - top >= distance + 48,
                      "Calendar header cannot be repositioned without losing observation")
        x = (left + right) // 2
        y = top + (bottom - top) * 3 // 4
        visual.insist(y - distance > top, "Calendar reposition would leave scroll area")
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y - distance), "350")
        time.sleep(0.35)
    # Android UIAutomator may omit accessibilityState.expanded; the real
    # adjacent first title and its actual date range are mandatory either way.
    # No retry tap or scroll; a local diagnostic preserves the exact failure.
    for attempt in range(8):
        xml = visual.ui_xml()
        visible = app_visible(visual, xml)
        calendar_header(visual, visible)
        upcoming = first_calendar_event(visible)
        if upcoming is not None:
            return upcoming
        if attempt < 7:
            time.sleep(0.35)
    raise RuntimeError("Calendar first event not observed immediately after exact button tap")


def scroll_bounds(visual, xml):
    eligible = []
    for node in visual.nodes(xml):
        if (node.attrib.get("package") == visual.APP_ID
                and node.attrib.get("scrollable") == "true"
                and node.attrib.get("visible-to-user") != "false"
                and visual.point(node) is not None
                and node.attrib.get("class") == "android.widget.ScrollView"):
            bounds = [int(n) for n in re.findall(r"\d+", node.attrib["bounds"])]
            left, top, right, bottom = bounds
            if bottom - top >= 240 and right - left >= 200:
                eligible.append(tuple(bounds))
    visual.insist(len(eligible) == 1, "Expected one visible native application scroll area")
    return eligible[0]


def scroll_until(visual, condition, steps=6):
    """Swipe only inside a single currently observed application ScrollView."""
    for attempt in range(steps + 1):
        xml = visual.ui_xml()
        observed = condition(app_visible(visual, xml))
        if observed is not None:
            return observed
        if attempt == steps:
            break
        left, top, right, bottom = scroll_bounds(visual, xml)
        x = (left + right) // 2
        # A short overlapping swipe keeps adjacent calendar rows observable.
        distance = min((bottom - top) // 3, 360)
        y = top + (bottom - top) * 3 // 4
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y - distance), "350")
        time.sleep(0.35)
    raise RuntimeError("Required native News content not observed in bounded scrolling")


def label_present(visible, label):
    return True if any(value == label for value, _, _ in visible) else None


def tap_app_label(visual, label):
    """Reject ambiguous targets and anything outside the isolated package."""
    visible = app_visible(visual, visual.ui_xml())
    matches = [node for value, _, node in visible if value == label]
    clicked = [node for node in matches if node.attrib.get("clickable") == "true"]
    chosen = clicked or matches
    visual.insist(len(chosen) == 1, "Missing or ambiguous native News action: " + label)
    x, y = visual.point(chosen[0])
    visual.shell("input", "tap", str(x), str(y))


def library_field_state(visual, xml):
    """Identify the exact native App Library edit control, not arbitrary text."""
    visible = app_visible(visual, xml)
    fields = [node for label, _, node in visible
              if label == "Apps suchen" and node.attrib.get("class") == "android.widget.EditText"]
    if len(fields) != 1:
        return None
    clears = [node for label, _, node in visible if label == "App-Suche zurücksetzen"]
    visual.insist(len(clears) <= 1, "Ambiguous App Library search reset")
    field = fields[0]
    value = normalized(field.attrib.get("text"))
    return field, ("" if value == "Apps suchen" else value), bool(clears)


def wait_library_field(visual, values, clear=None, attempts=8):
    for attempt in range(attempts):
        state = library_field_state(visual, visual.ui_xml())
        if state is not None:
            field, value, has_clear = state
            if value in values and (clear is None or clear == has_clear):
                return state
        if attempt + 1 < attempts:
            time.sleep(0.35)
    raise RuntimeError("Expected App Library search control/state not observed")


def open_news_from_library(visual):
    visual.expect_label("App-Bibliothek")
    tap_app_label(visual, "App-Bibliothek")
    # The mandatory Spotlight smoke searches Training and navigates to it.
    # Library.openHit does not reset dock.query; do not scroll a filtered list.
    _, value, has_clear = wait_library_field(visual, {"", "Training"})
    visual.insist(has_clear == bool(value), "App Library search reset state differs")
    if value == "Training":
        tap_app_label(visual, "App-Suche zurücksetzen")
        wait_library_field(visual, {""}, clear=False)
    # The actual diagnostic showed the genuine News tile visible after reset.
    # Do not focus the editor again: that opened the IME and obscured the field.
    # No text input is needed. Observe the actual target, or scroll only within
    # a verified native app scroll area. Its exact visible label is tapped once.
    scroll_until(visual, lambda nodes: label_present(nodes, "Alo News öffnen"))
    tap_app_label(visual, "Alo News öffnen")


def prepare_news_canvas(visual):
    visual.expect_label(HERO)
    # The previous reset may have focused the search field. Only a genuinely
    # visible IME may be dismissed; Back with an already hidden IME navigates.
    if visual.stable_ime_visibility():
        visual.shell("input", "keyevent", "4")
        visual.stable_ime_visibility(expected=False)
    visual.expect_label(HERO)


def diagnostic_news(visual, shots):
    """A bounded synthetic failure screenshot, never successful News evidence."""
    try:
        # Same already verified offline emulator and isolated app; avoid
        # retaining any unexpected app, raw XML or visible-label dump.
        connected = visual.command("adb", "devices").decode().splitlines()[1:]
        if ([row.split() for row in connected if row.strip()] != [[visual.SERIAL, "device"]]
                or visual.shell("getprop", "ro.kernel.qemu") != "1"
                or visual.shell("getprop", "ro.product.cpu.abi") != "x86_64"
                or visual.shell("settings", "get", "global", "airplane_mode_on") != "1"
                or not visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID))):
            return
        packages = {
            node.attrib.get("package") for node in visual.nodes(visual.ui_xml())
            if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"
        }
        if visual.APP_ID not in packages or not packages <= {
            visual.APP_ID, "android", "com.android.systemui", "com.android.inputmethod.latin"
        }:
            return
        data = visual.adb("exec-out", "screencap", "-p")
        if visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000:
            (shots / "diagnostic-news-failure.png").write_bytes(data)
            print("Synthetic News failure diagnostic only, not screenshot-pair acceptance")
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        return


def epoch_seconds(visual):
    value = visual.shell("date", "+%s")
    visual.insist(bool(re.fullmatch(r"[1-9]\d{9}", value)), "Invalid actual emulator epoch")
    epoch = int(value)
    visual.insist(abs(epoch - time.time()) <= 120, "Emulator clock unexpectedly differs from runner")
    return epoch


_preflight_issued = False
_pending_preflight = None


def require_news_runner(visual, check_kvm=True):
    # The capture step binds trusted Actions contexts explicitly. Do not rely on
    # shell-only defaults being exported identically to the Python subprocess.
    env = visual.os.environ
    checks = {
        "actions": env.get("GITHUB_ACTIONS") == "true",
        "manual": env.get("ALO_VISUAL_EVENT_NAME") == "workflow_dispatch",
        "linux": env.get("RUNNER_OS") == "Linux",
        "x64": env.get("RUNNER_ARCH") == "X64",
        "hosted": env.get("ALO_VISUAL_RUNNER_ENVIRONMENT") == "github-hosted",
    }
    if check_kvm:
        checks["kvm"] = visual.os.access("/dev/kvm", visual.os.R_OK | visual.os.W_OK)
    # Never print the environment or any raw variable values.
    phase = "preflight" if check_kvm else "continuation (KVM preflight already validated)"
    print("News runner guard " + phase + ": " + ", ".join(
        name + "=" + ("matched" if matched else "unmatched") for name, matched in checks.items()
    ))
    visual.insist(all(checks.values()),
                  "News requires the existing ephemeral CI KVM run; no local device")


def preflight_news(visual):
    """One-use capability; verify actual KVM access before baseline boot/capture."""
    global _preflight_issued, _pending_preflight
    visual.insist(not _preflight_issued, "News preflight may only be issued once per process")
    require_news_runner(visual)
    _preflight_issued = True
    permit = object()
    _pending_preflight = (permit, visual)
    return permit


def consume_news_preflight(visual, permit):
    global _pending_preflight
    pending = _pending_preflight
    _pending_preflight = None
    visual.insist(
        pending is not None and permit is pending[0] and visual is pending[1],
        "Missing valid one-use News preflight; no local device",
    )
    # We continue the already booted KVM-backed emulator in this same process.
    # Do NOT reopen KVM, adjust ACLs or claim current host KVM access. All
    # non-KVM context checks still apply; live device/package/offline and
    # successful baseline evidence are checked again below.
    require_news_runner(visual, check_kvm=False)


def capture_news(visual, shots, permit):
    """Called from existing guarded capture while the same fresh emulator is running."""
    consume_news_preflight(visual, permit)
    proof = json.loads((shots / "native-actions.json").read_text())
    visual.insist(
        proof.get("package") == visual.APP_ID and proof.get("actualEmulator") == visual.SERIAL
        and proof.get("offline") is True and proof.get("syntheticFixture") is True
        and proof.get("logicalDisplay") == [390, 800] and proof.get("pixelDisplay") == list(visual.PIXELS)
        and proof.get("observed") == ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"]
        and proof.get("parityClaim") is False,
        "Need verified same-run Spotlight native evidence before News",
    )
    visual.wait_boot()  # require same single emulator, QEMU, x86_64
    visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
                  and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)),
                  "Expected installed offline isolated fixture")
    visual.insist("780x1600" in visual.shell("wm", "size") and "320" in visual.shell("wm", "density"),
                  "Unexpected native News logical viewport")
    def shot(name):
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS, "Unexpected News screenshot dimensions")
        (shots / f"native-news-{name}.png").write_bytes(data)

    try:
        open_news_from_library(visual)
        prepare_news_canvas(visual)
        scroll_until(visual, lambda nodes: label_present(nodes, HERO) and label_present(nodes, DISCLAIMER))
        shot("landing")
        before = epoch_seconds(visual)
        current = scroll_until(visual, active_event)
        shot("active")
        upcoming = open_calendar_first_event(visual)
        shot("calendar")
        after = epoch_seconds(visual)
        visual.insist(0 <= after - before <= 120, "Event state observation exceeded bounded duration")
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        diagnostic_news(visual, shots)
        raise
    (shots / "native-news-actions.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "logicalDisplay": [390, 800], "epochBefore": before, "epochAfter": after,
        "active": current, "upcoming": upcoming,
        "observed": ["News landing", "active event status", "expanded calendar first event"],
        "parityClaim": False,
    }, ensure_ascii=False, indent=2) + "\n")


def valid_event(item, active=False):
    if not isinstance(item, dict) or set(item) != {"title", "range"}:
        return False
    if active and item == {"title": None, "range": None}:
        return True
    return (isinstance(item["title"], str) and TITLE.fullmatch(item["title"]) is not None
            and isinstance(item["range"], str) and RANGE.fullmatch(item["range"]) is not None)


def compare_news(visual, shots):
    for screen in SCREENS:
        for platform in ("native", "web"):
            name = shots / f"{platform}-news-{screen}.png"
            visual.insist(name.is_file() and visual.png_size(name.read_bytes()) == visual.PIXELS,
                          "Missing or mismatched News viewport: " + name.name)
    n = json.loads((shots / "native-news-actions.json").read_text())
    w = json.loads((shots / "web-news-actions.json").read_text())
    visual.insist(n.get("actualEmulator") == visual.SERIAL and n.get("offline") is True
                  and n.get("syntheticFixture") is True and n.get("logicalDisplay") == [390, 800]
                  and n.get("parityClaim") is False
                  and type(n.get("epochBefore")) is int and type(n.get("epochAfter")) is int
                  and 0 <= n["epochAfter"] - n["epochBefore"] <= 120
                  and valid_event(n.get("active"), active=True) and valid_event(n.get("upcoming"))
                  and n.get("observed") == ["News landing", "active event status", "expanded calendar first event"]
                  and w.get("realAccount") is False and w.get("syntheticFixture") is True
                  and w.get("logicalViewport") == [390, 800] and w.get("parityClaim") is False
                  and w.get("observed") == ["News landing", "active event status", "expanded calendar first event"]
                  and w.get("epochBefore") == n.get("epochBefore") and w.get("epochAfter") == n.get("epochAfter")
                  and w.get("active") == n.get("active") and w.get("upcoming") == n.get("upcoming"),
                  "News compared content evidence missing or unequal")
    (shots / "news-comparison.json").write_text(json.dumps({
        "pairs": list(SCREENS), "pixelSizeEach": list(visual.PIXELS),
        "meaning": "Real 390x800 outer viewport comparison, not pixel parity. Native inline calendar versus Web /season; different scroll, system bars, Mira capability and event games.",
        "samePrivateData": False, "parityClaim": False,
        "matchingActiveEvent": n["active"], "matchingFirstUpcomingEvent": n["upcoming"],
    }, ensure_ascii=False, indent=2) + "\n")
