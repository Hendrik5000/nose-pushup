"""One explicitly opted-in real local Mira metric screenshot; isolated runner only."""
import json
import re
import time

PROMPT = "1RM 100 kg x 5"
FIELD = "Frag Mira …"
BADGE = "Lokal bearbeitet, keine KI-Anfrage"
IME_PACKAGE = "com.android.inputmethod.latin"


class MissingImeRoot(RuntimeError):
    """Only this failure permits system-inset fallback."""
METRIC = {
    "title": "Visualisierte Antwort: Maximalkraft",
    "label": "Geschätztes 1RM",
    "value": "116,67 kg",
    "detail": "Epley-Schätzung, kein tatsächlich gemessener Bestwert.",
    "sourceLabel": "Quelle",
    "source": "Alo-Werkzeug",
    "footer": "Nur eine Darstellung der Antwort – keine Live-Abfrage.",
}
OBSERVED = ["typed explicit 1RM command", "local metric card"]


def unique_click_node(visual, visible, label):
    matches = {id(node): node for value, _, node in visible
               if value == label and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") != "false"}
    visual.insist(len(matches) == 1, "Missing or ambiguous exact Mira control: " + label)
    return next(iter(matches.values()))


def unique_click(visual, visible, label):
    return visual.point(unique_click_node(visual, visible, label))


def composer_node(visual, visible, expected):
    fields = {id(node): node for _, _, node in visible
              if node.attrib.get("class") == "android.widget.EditText"
              and node.attrib.get("enabled") != "false"}
    if len(fields) != 1:
        return None
    node = next(iter(fields.values()))
    actual = " ".join(node.attrib.get("text", "").split())
    if actual != expected and not (
        expected == FIELD and not actual and node.attrib.get("content-desc") == FIELD
    ):
        return None
    return node


def composer_field(visual, visible, expected):
    node = composer_node(visual, visible, expected)
    return visual.point(node) if node is not None else None


def node_bounds(visual, node):
    if node is None or visual.point(node) is None:
        return None
    return tuple(map(int, re.findall(r"\d+", node.attrib["bounds"])))


def valid_keyboard_geometry(visual, item):
    if not isinstance(item, dict) or set(item) != {"imePackage", "imeSource", "imeBounds", "composerBounds", "sendBounds"}:
        return False
    if item["imePackage"] != IME_PACKAGE or item["imeSource"] not in ("ui-xml-root", "aosp-window-insets"):
        return False
    def bounded(rect):
        return (isinstance(rect, (list, tuple)) and len(rect) == 4
                and all(type(value) is int for value in rect)
                and 0 <= rect[0] < rect[2] <= visual.PIXELS[0]
                and 0 <= rect[1] < rect[3] <= visual.PIXELS[1])
    ime, field, send = (item[key] for key in ("imeBounds", "composerBounds", "sendBounds"))
    if not all(bounded(rect) for rect in (ime, field, send)):
        return False
    # Full, docked keyboard only. These are validity checks, not inferred
    # bounds: every coordinate comes from observed package-scoped UI nodes.
    return (ime[1] > 0 and ime[2] - ime[0] >= visual.PIXELS[0] * 0.8
            and ime[3] - ime[1] >= visual.PIXELS[1] * 0.15
            and ime[3] >= visual.PIXELS[1] * 0.9
            and field[3] <= ime[1] and send[3] <= ime[1])


def keyboard_controls(visual, guard, xml):
    hierarchy = visual.ET.fromstring(xml)
    all_ime_nodes, roots = [], []
    packages = set()
    def visit(node, parent_package=None):
        package = node.attrib.get("package")
        rect = node_bounds(visual, node) if node.attrib.get("visible-to-user") != "false" else None
        if rect is not None:
            packages.add(package)
            if package == IME_PACKAGE:
                all_ime_nodes.append(rect)
                if parent_package != IME_PACKAGE:
                    roots.append(rect)
        for child in node:
            visit(child, package)
    visit(hierarchy)
    visual.insist(visual.APP_ID in packages and packages <= {
        visual.APP_ID, "android", "com.android.systemui", IME_PACKAGE
    }, "Unexpected visible package during keyboard evidence")
    visible = guard.app_visible(visual, xml)
    field = composer_node(visual, visible, PROMPT)
    visual.insist(field is not None, "Exact typed composer absent in keyboard-open snapshot")
    send = unique_click_node(visual, visible, "Senden")
    field, send = node_bounds(visual, field), node_bounds(visual, send)
    def overlaps(a, b):
        return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
    visual.insist(not any(overlaps(ime, control) for ime in all_ime_nodes for control in (field, send)),
                  "Actual visible keyboard node overlaps composer or send")
    return field, send, all_ime_nodes, roots


def keyboard_geometry(visual, guard, xml, system_frame=None):
    """Use a unique actual full AOSP IME hierarchy root; never guess its top."""
    field, send, all_ime_nodes, roots = keyboard_controls(visual, guard, xml)
    if system_frame is None:
        if len(roots) != 1 or len(all_ime_nodes) < 2:
            raise MissingImeRoot("Full AOSP IME root unavailable or ambiguous")
        ime = roots[0]
        source = "ui-xml-root"
    else:
        ime = system_frame
        source = "aosp-window-insets"
    visual.insist(all(ime[0] <= r[0] < r[2] <= ime[2] and
                      ime[1] <= r[1] < r[3] <= ime[3] for r in all_ime_nodes),
                  "AOSP IME descendant lies outside observed root")
    evidence = {"imePackage": IME_PACKAGE, "imeSource": source, "imeBounds": list(ime),
                "composerBounds": list(field), "sendBounds": list(send)}
    visual.insist(valid_keyboard_geometry(visual, evidence),
                  "Composer or send overlaps the actual keyboard, or root is not a full docked IME")
    return evidence


def unverified_keyboard_observation(visual, guard, xml, partial_system_frame):
    # Not acceptance of keyboard geometry. Require the exact real own-app
    # controls and reject any actual observed overlap/unknown package.
    field, send, _, _ = keyboard_controls(visual, guard, xml)
    if partial_system_frame is not None:
        # Even if selected/bound IME identity is unavailable, an observed
        # actual inset frame cannot be ignored if it proves obstruction.
        keyboard_geometry(visual, guard, xml, system_frame=partial_system_frame)
    return {"imePackage": None, "imeSource": "unavailable", "imeBounds": None,
            "composerBounds": list(field), "sendBounds": list(send)}


def valid_keyboard_observation(visual, item):
    if valid_keyboard_geometry(visual, item):
        return True
    if not isinstance(item, dict) or set(item) != {"imePackage", "imeSource", "imeBounds", "composerBounds", "sendBounds"}:
        return False
    if item["imeSource"] != "unavailable" or item["imePackage"] is not None or item["imeBounds"] is not None:
        return False
    return all(isinstance(rect, (tuple, list)) and len(rect) == 4
               and all(type(value) is int for value in rect)
               and 0 <= rect[0] < rect[2] <= visual.PIXELS[0]
               and 0 <= rect[1] < rect[3] <= visual.PIXELS[1]
               for rect in (item["composerBounds"], item["sendBounds"]))


def system_ime_identity(visual, dump):
    # AOSP android-15.0.0_r5 InputMethodManagerService.dump prints current
    # selected method, actual bound method, connection state and token display.
    if len(dump) > 2_000_000 or visual.ime_visibility(dump) is not True:
        return None
    selected = re.findall(r"^\s*mCurMethodId=(\S+)\s*$", dump, re.M)
    bindings = re.findall(r"^\s*mCurId=.*$", dump, re.M)
    display = re.findall(r"^\s*mCurTokenDisplayId=(\d+)\s*$", dump, re.M)
    bound = re.fullmatch(r"mCurId=(\S+) mHaveConnection=true mBoundToMethod=true mVisibleBound=true",
                         bindings[0].strip()) if len(bindings) == 1 else None
    if len(selected) != 1 or bound is None or selected[0] != bound[1] or display != ["0"]:
        return None
    if not re.fullmatch(re.escape(IME_PACKAGE) + r"/[.A-Za-z0-9_$]+", selected[0]):
        return None
    return selected[0]


def display_ime_frame(visual, dump):
    # AOSP r5 WindowManagerService "displays" -> RootWindowContainer ->
    # DisplayContent.dump -> InsetsStateController global state -> source.dump.
    # Parse only the default display's actual raw global InsetsState before
    # its Control map; ignore duplicate provider/other-window dumps.
    if len(dump) > 2_000_000:
        return None
    lines = [line.strip() for line in dump.splitlines()]
    header = "WINDOW MANAGER DISPLAY CONTENTS (dumpsys window displays)"
    if lines.count(header) != 1:
        return None
    displays = [i for i, line in enumerate(lines) if line.startswith("Display: mDisplayId=")]
    if len(displays) != 1 or not re.fullmatch(r"Display: mDisplayId=0(?: \(organized\))?", lines[displays[0]]):
        return None
    if lines.index(header) >= displays[0]:
        return None
    section = lines[displays[0]+1:]
    focus = [line for line in section if line.startswith("mCurrentFocus=")]
    if len(focus) != 1 or not re.search(r"\s" + re.escape(visual.APP_ID) + r"/[^\s}]+}", focus[0]):
        return None
    controllers = [i for i, line in enumerate(section) if line == "WindowInsetsStateController"]
    if len(controllers) != 1:
        return None
    controller = section[controllers[0]+1:]
    end = [i for i, line in enumerate(controller) if line == "Control map:"]
    if len(end) != 1:
        return None
    state = controller[:end[0]]
    if state.count("InsetsState") != 1:
        return None
    state = state[state.index("InsetsState")+1:]
    frames = [line for line in state if line.startswith("mDisplayFrame=")]
    if frames != [f"mDisplayFrame=Rect(0, 0 - {visual.PIXELS[0]}, {visual.PIXELS[1]})"]:
        return None
    sources = [line for line in state if re.match(r"InsetsSource id=\S+ type=ime(?: |$)", line)]
    if len(sources) != 1:
        return None
    rect = r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"
    match = re.fullmatch(r"InsetsSource id=[0-9a-f]+ type=ime frame=" + rect
                         + r"(?: visibleFrame=" + rect + r")? visible=true flags=[A-Z_|]*"
                         + r" sideHint=BOTTOM boundingRects=(?:null|\[[^\r\n]*\])", sources[0])
    if not match:
        return None
    frame = tuple(map(int, match.groups()[:4]))
    if not (0 <= frame[0] < frame[2] <= visual.PIXELS[0]
            and 0 <= frame[1] < frame[3] <= visual.PIXELS[1]):
        return None
    if match.group(5) is not None:
        visible = tuple(map(int, match.groups()[4:]))
        if not (frame[0] <= visible[0] < visible[2] <= frame[2]
                and frame[1] <= visible[1] < visible[3] <= frame[3]):
            return None
    return frame


def checked_system_identity(visual, dump):
    # Missing serialization is distinct from observed foreign, stale or
    # contradictory state. Known fields must all be valid if present.
    visual.insist(len(dump) <= 2_000_000, "Oversized IME state")
    found = system_ime_identity(visual, dump)
    if found is not None:
        return found
    lines = [line.strip() for line in dump.splitlines()]
    selected = [line for line in lines if line.startswith("mCurMethodId=")]
    binding = [line for line in lines if line.startswith("mCurId=")]
    display = [line for line in lines if line.startswith("mCurTokenDisplayId=")]
    shown = [line for line in lines if line.startswith("mInputShown=")]
    component = re.escape(IME_PACKAGE) + r"/[.A-Za-z0-9_$]+"
    visual.insist(len(selected) <= 1 and len(binding) <= 1 and len(display) <= 1,
                  "Ambiguous system IME identity")
    visual.insist(not selected or re.fullmatch(r"mCurMethodId=" + component, selected[0]),
                  "Foreign or invalid selected IME")
    visual.insist(not binding or re.fullmatch(r"mCurId=" + component
                  + r" mHaveConnection=true mBoundToMethod=true mVisibleBound=true", binding[0]),
                  "Foreign, invalid or stale bound IME")
    visual.insist(not display or display == ["mCurTokenDisplayId=0"], "Wrong IME token display")
    visual.insist(not shown or set(shown) == {"mInputShown=true"}, "Stale or ambiguous IME visibility")
    if selected and binding:
        visual.insist(selected[0].split("=")[1] == binding[0].split(" ")[0].split("=")[1],
                      "Selected and bound IME differ")
    visual.insist(not (selected and binding and display and shown),
                  "Unrecognized complete IME identity serialization")
    return None


def checked_display_frame(visual, dump):
    visual.insist(len(dump) <= 2_000_000, "Oversized display state")
    frame = display_ime_frame(visual, dump)
    if frame is not None:
        return frame
    lines = [line.strip() for line in dump.splitlines()]
    header = "WINDOW MANAGER DISPLAY CONTENTS (dumpsys window displays)"
    displays = [i for i, line in enumerate(lines) if line.startswith("Display: mDisplayId=")]
    visual.insist(lines.count(header) <= 1 and len(displays) <= 1, "Ambiguous display state")
    if displays:
        visual.insist(re.fullmatch(r"Display: mDisplayId=0(?: \(organized\))?", lines[displays[0]]),
                      "Wrong display for keyboard evidence")
    section = lines[displays[0]+1:] if displays else lines
    focus = [line for line in section if line.startswith("mCurrentFocus=")]
    visual.insist(len(focus) <= 1 and (not focus or re.search(r"\s" + re.escape(visual.APP_ID)
                  + r"/[^\s}]+}", focus[0])), "Foreign or ambiguous focused window")
    controllers = [i for i, line in enumerate(section) if line == "WindowInsetsStateController"]
    visual.insist(len(controllers) <= 1, "Ambiguous global inset controller")
    if not controllers:
        visual.insist(not any(re.match(r"InsetsSource id=\S+ type=ime(?: |$)", line) for line in section),
                      "Recognisable IME source outside global inset controller")
        return None
    controller = section[controllers[0]+1:]
    end = [i for i, line in enumerate(controller) if line == "Control map:"]
    visual.insist(len(end) <= 1, "Ambiguous global inset control map")
    state = controller[:end[0]] if end else controller
    visual.insist(state.count("InsetsState") <= 1, "Ambiguous global inset state")
    if "InsetsState" not in state:
        return None
    state = state[state.index("InsetsState")+1:]
    frames = [line for line in state if line.startswith("mDisplayFrame=")]
    visual.insist(len(frames) <= 1 and (not frames or frames == [
        f"mDisplayFrame=Rect(0, 0 - {visual.PIXELS[0]}, {visual.PIXELS[1]})"
    ]), "Invalid display frame")
    sources = [line for line in state if re.match(r"InsetsSource id=\S+ type=ime(?: |$)", line)]
    visual.insist(len(sources) <= 1, "Ambiguous current IME sources")
    # If a recognisable raw IME source exists, a malformed/hidden/stale or
    # wrong geometry is a genuine hard stop, not the unavailable path.
    visual.insist(not sources, "Invalid or incomplete observed IME source frame")
    return None


def system_ime_snapshot(visual):
    # No raw system dump is logged, saved, shared or used as a data source
    # beyond these exact identity/geometry fields on the fresh isolated VM.
    ime_id = checked_system_identity(visual, visual.shell("dumpsys", "input_method"))
    frame = checked_display_frame(visual, visual.shell("dumpsys", "window", "displays"))
    return ime_id, frame


def capture_keyboard(visual, guard, shots):
    # Same already installed isolated device, no external packages or real
    # contacts. APK verifier blocks INTERNET, RECORD_AUDIO and READ_CONTACTS.
    same_device(visual)
    visual.insist(visual.stable_ime_visibility(expected=True) is True,
                  "Actual software IME must be shown for keyboard evidence")
    try:
        evidence = keyboard_geometry(visual, guard, visual.ui_xml())
    except MissingImeRoot:
        # #16 exposed no unique full IME root. Use the actual AOSP global
        # visible IME frame, bracket fresh app XML AND the screenshot by
        # unchanged selected/bound IME identity and system inset geometry.
        before = system_ime_snapshot(visual)
        def read_current():
            xml = visual.ui_xml()
            if before[0] is not None and before[1] is not None:
                return keyboard_geometry(visual, guard, xml, system_frame=before[1])
            try:
                return keyboard_geometry(visual, guard, xml)
            except MissingImeRoot:
                # Missing geometry serialization only. Never claim a verified
                # keyboard layout from a screenshot or guessed inset; the
                # typed local turn can still be tested after actual IME hide.
                return unverified_keyboard_observation(visual, guard, xml, before[1])
        evidence = read_current()
        visual.insist(visual.stable_ime_visibility(expected=True) is True,
                      "Keyboard changed before screenshot")
        data = visual.adb("exec-out", "screencap", "-p")
        again = read_current()
        after = system_ime_snapshot(visual)
        visual.insist(visual.stable_ime_visibility(expected=True) is True
                      and before == after and evidence == again,
                      "Current AOSP IME state or composer changed during screenshot")
        if not valid_keyboard_geometry(visual, evidence):
            print("Keyboard geometry unavailable; native-only screenshot for human review, no automated acceptance")
    else:
        data = visual.adb("exec-out", "screencap", "-p")
    visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                  "Unexpected keyboard screenshot dimensions")
    (shots / "native-mira-keyboard.png").write_bytes(data)
    return evidence


def wait_state(visual, guard, condition, message, attempts=8):
    for attempt in range(attempts):
        visible = guard.app_visible(visual, visual.ui_xml())
        state = condition(visible)
        if state is not None:
            return state
        if attempt + 1 < attempts:
            time.sleep(0.35)
    raise RuntimeError(message)


def restored_at_baseline(visual, keyboard, baseline, observed):
    if not valid_keyboard_observation(visual, keyboard):
        return False
    for rect in (baseline, observed):
        if not (isinstance(rect, (list, tuple)) and len(rect) == 4
                and all(type(value) is int for value in rect)
                and 0 <= rect[0] < rect[2] <= visual.PIXELS[0]
                and 0 <= rect[1] < rect[3] <= visual.PIXELS[1]):
            return False
    # Compare measured bottom edges, not fixed screen positions. One eighth of
    # original line height is a small scale-relative tolerance for native font
    # rounding. A residual keyboard-size gap would fail this readback.
    tolerance = max(1, (baseline[3] - baseline[1]) // 8)
    return (baseline[3] > keyboard["composerBounds"][3] + tolerance
            and abs(observed[3] - baseline[3]) <= tolerance)


def valid_dismissal(visual, keyboard, item):
    if not isinstance(item, dict) or set(item) != {"baselineComposer", "restoredDraftComposer", "clearedComposer"}:
        return False
    return (restored_at_baseline(visual, keyboard, item["baselineComposer"], item["restoredDraftComposer"])
            and restored_at_baseline(visual, keyboard, item["baselineComposer"], item["clearedComposer"]))


def composer_bounds(visual, visible, expected):
    return node_bounds(visual, composer_node(visual, visible, expected))


def metric_readback(visible):
    # A true local marker and every distinct visible metric field are required
    # in the SAME snapshot. The screenshot must show actual card, not just text
    # answer or a fake matching value in a prompt.
    labels = [label for label, _, _ in visible]
    if labels.count(BADGE) != 1:
        return None
    result = {}
    for key, expected in METRIC.items():
        matches = [label for label in labels if label == expected]
        if len(matches) != 1:
            return None
        result[key] = matches[0]
    return result


def same_device(visual):
    visual.wait_boot()  # same sole QEMU x86_64 emulator and explicit serial
    visual.insist(
        visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
        and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)),
        "Expected installed offline isolated fixture",
    )
    visual.insist("780x1600" in visual.shell("wm", "size")
                  and "320" in visual.shell("wm", "density"), "Wrong Mira metric viewport")


def diagnostic_metric(visual, shots):
    try:
        # Distinct diagnostic only. Never persist raw hierarchy or unknown app.
        same_device(visual)
        packages = {node.attrib.get("package") for node in visual.nodes(visual.ui_xml())
                    if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"}
        if visual.APP_ID not in packages or not packages <= {
            visual.APP_ID, "android", "com.android.systemui", "com.android.inputmethod.latin"
        }:
            return
        data = visual.adb("exec-out", "screencap", "-p")
        if visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000:
            (shots / "diagnostic-mira-metric-failure.png").write_bytes(data)
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        return


def closed_composer_readback(visual, guard, expected, bounds):
    # Own isolated AOSP fixture only; no external app or visible IME.
    xml = visual.ui_xml()
    packages = {node.attrib.get("package") for node in visual.nodes(xml)
                if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"}
    visual.insist(visual.APP_ID in packages and packages <= {
        visual.APP_ID, "android", "com.android.systemui"
    }, "Unexpected visible package during keyboard-closed evidence")
    visible = guard.app_visible(visual, xml)
    visual.insist(composer_bounds(visual, visible, expected) == bounds,
                  "Keyboard-closed composer changed before evidence")
    return visible


def record_dismissal_observation(visual, shots, baseline, restored=None):
    # Bounded synthetic diagnostic only, never acceptance. Persist exact
    # already-observed Rects and their signed bottom-edge delta, not raw XML
    # or dumps. Write baseline before typing; update before strict assertion.
    (shots / "diagnostic-mira-dismissal-observation.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "logicalDisplay": [390, 800], "diagnosticOnly": True, "parityClaim": False,
        "baselineComposer": list(baseline),
        "restoredDraftComposer": list(restored) if restored is not None else None,
        "deltaBottomPixels": restored[3] - baseline[3] if restored is not None else None,
    }, indent=2) + "\n")


def capture_metric(visual, shots, guard, permit, include_read_aloud=False):
    # Reuse the genuine existing one-use optional capture capability, only
    # issued before baseline by the mutually exclusive explicit manual flag.
    guard.consume_news_preflight(visual, permit)
    proof = json.loads((shots / "native-actions.json").read_text())
    visual.insist(
        proof.get("package") == visual.APP_ID and proof.get("actualEmulator") == visual.SERIAL
        and proof.get("offline") is True and proof.get("syntheticFixture") is True
        and proof.get("logicalDisplay") == [390, 800] and proof.get("pixelDisplay") == list(visual.PIXELS)
        and proof.get("observed") == ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"]
        and proof.get("parityClaim") is False,
        "Need verified same-run Spotlight evidence before Mira",
    )
    same_device(visual)
    try:
        # Fresh fixture starts from Training. The default Dock has a genuine
        # Mira tab; never open a provider setting, microphone, or other action.
        x, y = unique_click(visual, guard.app_visible(visual, visual.ui_xml()), "Mira")
        visual.shell("input", "tap", str(x), str(y))
        def blank(visible):
            if any(label in (BADGE, PROMPT, METRIC["title"]) for label, _, _ in visible):
                raise RuntimeError("Unexpected pre-existing local metric")
            return composer_bounds(visual, visible, FIELD)
        baseline_composer = wait_state(visual, guard, blank, "Fresh Mira composer not observed")
        visual.insist(visual.stable_ime_visibility(expected=False) is False,
                      "Fresh keyboard-closed baseline required")
        same_device(visual)
        current_baseline = closed_composer_readback(visual, guard, FIELD, baseline_composer)
        visual.insist(blank(current_baseline) == baseline_composer,
                      "Fresh synthetic keyboard-closed baseline changed")
        baseline_image = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(baseline_image) == visual.PIXELS and len(baseline_image) <= 8_000_000,
                      "Unexpected keyboard-closed baseline screenshot dimensions")
        (shots / "native-mira-keyboard-baseline.png").write_bytes(baseline_image)
        record_dismissal_observation(visual, shots, baseline_composer)
        x = (baseline_composer[0] + baseline_composer[2]) // 2
        y = (baseline_composer[1] + baseline_composer[3]) // 2
        visual.shell("input", "tap", str(x), str(y))
        # Fixed ASCII-only public synthetic command; no arbitrary ADB input,
        # clipboard, account content or voice. Read exact typed text before send.
        visual.shell("input", "text", "1RM%s100%skg%sx%s5")
        wait_state(visual, guard, lambda nodes: composer_field(visual, nodes, PROMPT),
                   "Exact synthetic 1RM command not observed before send")
        # The #14 diagnostic showed the real keyboard obscuring the composer.
        # Require a full observed keyboard-open layout before hiding it; a
        # hidden-keyboard send alone does not establish keyboard usability.
        keyboard = capture_keyboard(visual, guard, shots)
        # Re-read immediately before Back; the IME may already have hidden.
        if visual.stable_ime_visibility():
            visual.shell("input", "keyevent", "4")
            visual.stable_ime_visibility(expected=False)
        restored_composer = wait_state(visual, guard, lambda nodes: composer_bounds(visual, nodes, PROMPT),
                                       "Exact synthetic draft not observed after keyboard check")
        dismissal = {"baselineComposer": list(baseline_composer),
                     "restoredDraftComposer": list(restored_composer)}
        # Before the strict assertion, retain measured synthetic position
        # and delta after verified hide. If the geometry is wrong, the separate
        # diagnostic survives and the run MUST still fail before Send.
        same_device(visual)
        visual.insist(visual.stable_ime_visibility(expected=False) is False,
                      "Keyboard reopened before dismissal screenshot")
        closed_composer_readback(visual, guard, PROMPT, restored_composer)
        record_dismissal_observation(visual, shots, baseline_composer, restored_composer)
        visual.insist(restored_at_baseline(visual, keyboard, baseline_composer, restored_composer),
                      "Composer did not return to measured keyboard-closed baseline")
        # Genuine native-only dismissal evidence: exact typed draft preserved,
        # keyboard hidden, composer back at baseline. Re-read before one send.
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                      "Unexpected dismissal screenshot dimensions")
        (shots / "native-mira-keyboard-dismissed.png").write_bytes(data)
        visible = guard.app_visible(visual, visual.ui_xml())
        visual.insist(composer_bounds(visual, visible, PROMPT) == restored_composer,
                      "Mira composer changed before send")
        x, y = unique_click(visual, visible, "Senden")
        visual.shell("input", "tap", str(x), str(y))
        # Confirm actual cleared composer before dismissing a genuinely shown
        # keyboard; never send a Back on an already hidden keyboard.
        wait_state(visual, guard, lambda nodes: composer_field(visual, nodes, FIELD),
                   "Mira did not finish typed local turn")
        if visual.stable_ime_visibility():
            visual.shell("input", "keyevent", "4")
            visual.stable_ime_visibility(expected=False)
        cleared_composer = wait_state(visual, guard, lambda nodes: composer_bounds(visual, nodes, FIELD),
                                      "Mira composer not visible after keyboard check")
        dismissal["clearedComposer"] = list(cleared_composer)
        visual.insist(valid_dismissal(visual, keyboard, dismissal),
                      "Cleared composer did not retain measured keyboard-closed baseline")
        result = wait_state(visual, guard, metric_readback,
                            "Complete current local badge and metric card not visible")
        same_device(visual)
        # Re-read after the device safety check; no stale earlier comparison.
        visual.insist(metric_readback(guard.app_visible(visual, visual.ui_xml())) == result,
                      "Metric card changed before screenshot")
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS, "Unexpected metric screenshot dimensions")
        (shots / "native-mira-metric.png").write_bytes(data)
        # Tap only the synthetic own-app answer, never private content. The
        # exact success receipt requires the real native clipboard bridge.
        visible = guard.app_visible(visual, visual.ui_xml())
        visual.insist(metric_readback(visible) == result, "Metric changed before answer copy")
        x, y = unique_click(visual, visible, "Antwort kopieren")
        visual.shell("input", "tap", str(x), str(y))
        copy_received = wait_state(
            visual, guard, lambda nodes: (True if
                metric_readback(nodes) == result
                and sum(value == "Kopiert" for value, _, _ in nodes) == 1
                else None
            ), "Native Mira answer copy did not confirm")
        visual.insist(copy_received is True, "Missing native copy receipt")
        same_device(visual)
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS, "Unexpected copy screenshot dimensions")
        (shots / "native-mira-answer-copy.png").write_bytes(data)
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        diagnostic_metric(visual, shots)
        raise
    (shots / "native-mira-metric-actions.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "typedCommand": PROMPT, "logicalDisplay": [390, 800],
        "observed": OBSERVED, "keyboard": keyboard,
        "keyboardGeometryVerified": valid_keyboard_geometry(visual, keyboard),
        "keyboardGeometryStatus": "verified" if valid_keyboard_geometry(visual, keyboard) else "unavailable",
        "dismissal": dismissal, "localBadge": BADGE,
        "metric": result, "nativeAnswerCopyConfirmed": copy_received, "parityClaim": False,
    }, ensure_ascii=False, indent=2) + "\n")
    if include_read_aloud:
        capture_read_aloud(visual, shots, guard, result)


# Native voice readiness and the actual onStart each have a 6 s deadline.
# A UI dump can be slow; permit extra observed polling without assuming start.
READ_START_ATTEMPTS = 16
READ = "Miras Antwort vorlesen"
STOP = "Miras Antwort stoppen"
READ_PHASES = {
    "starting": "Vorlesen wird vorbereitet", "speaking": "Mira liest vor",
    "stopping": "Vorlesen wird gestoppt", "stopped": "Vorlesen gestoppt",
    "done": "Vorlesen beendet",
    "error": "Vorlesen nicht verfügbar. Prüfe die Sprachausgabe deines Geräts.",
    "stop-error": "Stoppen fehlgeschlagen. Tippe erneut auf Stoppen.",
}


def read_state(visual, guard, result):
    xml = visual.ui_xml()
    packages = {node.attrib.get("package") for node in visual.nodes(xml)
                if visual.point(node) is not None and node.attrib.get("visible-to-user") != "false"}
    visual.insist(visual.APP_ID in packages and packages <= {
        visual.APP_ID, "android", "com.android.systemui"
    }, "Unexpected visible package during read-aloud evidence")
    visible = guard.app_visible(visual, xml)
    visual.insist(metric_readback(visible) == result, "Current local metric changed during read-aloud")
    labels = [label for label, _, _ in visible]
    phases = [phase for phase, label in READ_PHASES.items() if label in labels]
    visual.insist(len(phases) <= 1 and all(labels.count(READ_PHASES[p]) == 1 for p in phases),
                  "Ambiguous read-aloud phase")
    phase = phases[0] if phases else "idle"
    control = STOP if phase in ("starting", "speaking", "stop-error") else READ
    if phase == "stopping":
        # A pending native stop is not a successful receipt.
        visual.insist(labels.count(STOP) == 1 and READ not in labels, "Invalid pending stop control")
        return phase, None
    visual.insist((STOP if control == READ else READ) not in labels, "Ambiguous read-aloud control")
    return phase, unique_click(visual, visible, control)


def capture_read_aloud(visual, shots, guard, result):
    # Same exact already-tested synthetic message, no arbitrary text/voice
    # injection, no audio recording. AOSP runner deliberately uses -no-audio;
    # an onStart callback proves engine progress, never acoustic playback.
    same_device(visual)
    visual.insist(visual.stable_ime_visibility(expected=False) is False,
                  "Keyboard reopened before read-aloud")
    phase, point = read_state(visual, guard, result)
    visual.insist(phase == "idle", "Read-aloud already active before explicit test")
    visual.shell("input", "tap", *map(str, point))
    phases = []
    clicked_stop = False
    status = "start-not-observed"
    for attempt in range(READ_START_ATTEMPTS):
        phase, point = read_state(visual, guard, result)
        if phase not in phases:
            phases.append(phase)
        if phase == "speaking":
            # Click once only on the newly read native onStart phase, not on
            # "starting". Never tap arbitrary coordinates or retry a race.
            visual.shell("input", "tap", *map(str, point))
            clicked_stop = True
            status = "stop-not-confirmed"
            break
        if phase in ("error", "done", "stopped", "stop-error"):
            status = "engine-error" if phase == "error" else "start-not-observed"
            break
        time.sleep(0.35)
    if clicked_stop:
        for attempt in range(8):
            phase, _ = read_state(visual, guard, result)
            if phase not in phases:
                phases.append(phase)
            if phase == "stopped":
                status = "native-start-stop-confirmed"
                break
            if phase in ("stop-error", "error", "done", "starting"):
                status = "stop-not-confirmed"
                break
            time.sleep(0.35)
    same_device(visual)
    phase, _ = read_state(visual, guard, result)
    if phase not in phases:
        phases.append(phase)
    if clicked_stop:
        status = "native-start-stop-confirmed" if phase == "stopped" else "stop-not-confirmed"
    elif phase == "error":
        status = "engine-error"
    elif "speaking" in phases:
        status = "late-start-not-stopped"
    else:
        status = "start-not-observed"
    data = visual.adb("exec-out", "screencap", "-p")
    visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000,
                  "Unexpected native read-aloud screenshot dimensions")
    (shots / "native-mira-read-aloud.png").write_bytes(data)
    proof = {
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "typedCommand": PROMPT, "readClicked": True, "stopClicked": clicked_stop,
        "observedPhases": phases, "finalPhase": phase, "status": status,
        "audiblePlaybackVerified": False, "parityClaim": False,
    }
    (shots / "native-mira-read-aloud-actions.json").write_text(json.dumps(proof, indent=2) + "\n")
    print("Native read-aloud engine callback evidence: " + status + "; audio not verified")


def compare_read_aloud(visual, shots):
    proof = json.loads((shots / "native-mira-read-aloud-actions.json").read_text())
    visual.insist(proof.get("syntheticFixture") is True and proof.get("actualEmulator") == visual.SERIAL
                  and proof.get("offline") is True and proof.get("typedCommand") == PROMPT
                  and proof.get("readClicked") is True and type(proof.get("stopClicked")) is bool
                  and proof.get("audiblePlaybackVerified") is False and proof.get("parityClaim") is False,
                  "Invalid isolated read-aloud receipt")
    phases, status, final = proof.get("observedPhases"), proof.get("status"), proof.get("finalPhase")
    visual.insist(isinstance(phases, list) and bool(phases) and all(
        p in ("idle", *READ_PHASES) for p in phases) and len(phases) == len(set(phases))
        and final in phases, "Invalid observed read-aloud phases")
    if status == "native-start-stop-confirmed":
        visual.insist(proof["stopClicked"] and "speaking" in phases and final == "stopped"
                      and phases.index("speaking") < phases.index("stopped"),
                      "No actual ordered native onStart/stop receipt")
    elif status == "engine-error":
        visual.insist(not proof["stopClicked"] and final == "error", "No actual engine error receipt")
    elif status == "start-not-observed":
        visual.insist(not proof["stopClicked"] and "speaking" not in phases
                      and final != "error", "Unexpected start or explicit error receipt")
    elif status == "late-start-not-stopped":
        visual.insist(not proof["stopClicked"] and "speaking" in phases,
                      "Invalid late start observation")
    elif status == "stop-not-confirmed":
        visual.insist(proof["stopClicked"] and "speaking" in phases and final != "stopped",
                      "Invalid unconfirmed stop observation")
    else:
        raise RuntimeError("Unknown read-aloud result")
    image = shots / "native-mira-read-aloud.png"
    visual.insist(image.is_file() and visual.png_size(image.read_bytes()) == visual.PIXELS,
                  "Missing actual read-aloud screenshot")
    print("Read-aloud diagnostic: " + status + " (no audible playback or parity claim)")


def compare_metric(visual, shots):
    for name in ("native-mira-keyboard-baseline.png", "native-mira-keyboard.png", "native-mira-keyboard-dismissed.png"):
        keyboard_shot = shots / name
        visual.insist(keyboard_shot.is_file() and visual.png_size(keyboard_shot.read_bytes()) == visual.PIXELS,
                      "Missing actual native keyboard or dismissal screenshot")
    copy_shot = shots / "native-mira-answer-copy.png"
    visual.insist(copy_shot.is_file() and visual.png_size(copy_shot.read_bytes()) == visual.PIXELS,
                  "Missing actual native answer-copy screenshot")
    for side in ("native", "web"):
        path = shots / f"{side}-mira-metric.png"
        visual.insist(path.is_file() and visual.png_size(path.read_bytes()) == visual.PIXELS,
                      "Missing exact metric screenshot")
    native = json.loads((shots / "native-mira-metric-actions.json").read_text())
    web = json.loads((shots / "web-mira-metric-actions.json").read_text())
    diagnostic = json.loads((shots / "diagnostic-mira-dismissal-observation.json").read_text())
    for item in (native, web):
        visual.insist(item.get("syntheticFixture") is True and item.get("typedCommand") == PROMPT
                      and item.get("observed") == OBSERVED and item.get("metric") == METRIC
                      and item.get("parityClaim") is False, "Missing actual matching local metric evidence")
    visual.insist(native.get("actualEmulator") == visual.SERIAL and native.get("offline") is True
                  and native.get("logicalDisplay") == [390, 800] and native.get("localBadge") == BADGE
                  and valid_keyboard_observation(visual, native.get("keyboard"))
                  and native.get("keyboardGeometryVerified") is valid_keyboard_geometry(visual, native.get("keyboard"))
                  and native.get("keyboardGeometryStatus") == ("verified" if valid_keyboard_geometry(visual, native.get("keyboard")) else "unavailable")
                  and valid_dismissal(visual, native.get("keyboard"), native.get("dismissal"))
                  and native.get("nativeAnswerCopyConfirmed") is True,
                  "Missing isolated native metric or local badge evidence")
    baseline = native["dismissal"]["baselineComposer"]
    restored = native["dismissal"]["restoredDraftComposer"]
    visual.insist(
        diagnostic == {"syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
                       "logicalDisplay": [390, 800], "diagnosticOnly": True, "parityClaim": False,
                       "baselineComposer": baseline, "restoredDraftComposer": restored,
                       "deltaBottomPixels": restored[3] - baseline[3]},
        "Measured dismissal diagnostic differs from final actual evidence",
    )
    visual.insist(web.get("realAccount") is False and web.get("providerRequests") == 0
                  and type(web.get("providerRequests")) is int
                  and web.get("logicalViewport") == [390, 800],
                  "Missing isolated Web metric or zero provider-attempt evidence")
    print("Local Mira metric pair passed; keyboard geometry: " + native["keyboardGeometryStatus"])
    (shots / "mira-metric-comparison.json").write_text(json.dumps({
        "pair": "local 1RM metric card", "pixelSizeEach": list(visual.PIXELS),
        "matchingMetric": native["metric"], "localMetricVerified": True, "nativeLocalBadgeObserved": True,
        "nativeKeyboardGeometry": native["keyboard"],
        "keyboardGeometryVerified": native["keyboardGeometryVerified"],
        "keyboardGeometryStatus": native["keyboardGeometryStatus"],
        "nativeDismissalGeometry": native["dismissal"], "dismissalGeometryVerified": True,
        "nativeAnswerCopyConfirmed": True,
        "nativeOnlyKeyboardScreenshots": ["native-mira-keyboard-baseline.png", "native-mira-keyboard.png", "native-mira-keyboard-dismissed.png"],
        "webProviderRequests": 0, "samePrivateData": False, "parityClaim": False,
        "meaning": "Real typed deterministic 1RM estimate in both isolated UIs, not pixel parity or a measured personal best.",
    }, ensure_ascii=False, indent=2) + "\n")
