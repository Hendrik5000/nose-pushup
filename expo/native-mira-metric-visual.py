"""One explicitly opted-in real local Mira metric screenshot; isolated runner only."""
import json
import time

PROMPT = "1RM 100 kg x 5"
FIELD = "Frag Mira …"
BADGE = "Lokal bearbeitet, keine KI-Anfrage"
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


def unique_click(visual, visible, label):
    matches = {id(node): node for value, _, node in visible
               if value == label and node.attrib.get("clickable") == "true"
               and node.attrib.get("enabled") != "false"}
    visual.insist(len(matches) == 1, "Missing or ambiguous exact Mira control: " + label)
    return visual.point(next(iter(matches.values())))


def composer_field(visual, visible, expected):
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
    return visual.point(node)


def wait_state(visual, guard, condition, message, attempts=8):
    for attempt in range(attempts):
        visible = guard.app_visible(visual, visual.ui_xml())
        state = condition(visible)
        if state is not None:
            return state
        if attempt + 1 < attempts:
            time.sleep(0.35)
    raise RuntimeError(message)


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


def capture_metric(visual, shots, guard, permit):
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
            return composer_field(visual, visible, FIELD)
        x, y = wait_state(visual, guard, blank, "Fresh Mira composer not observed")
        visual.shell("input", "tap", str(x), str(y))
        # Fixed ASCII-only public synthetic command; no arbitrary ADB input,
        # clipboard, account content or voice. Read exact typed text before send.
        visual.shell("input", "text", "1RM%s100%skg%sx%s5")
        wait_state(visual, guard, lambda nodes: composer_field(visual, nodes, PROMPT),
                   "Exact synthetic 1RM command not observed before send")
        visible = guard.app_visible(visual, visual.ui_xml())
        visual.insist(composer_field(visual, visible, PROMPT) is not None,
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
        wait_state(visual, guard, lambda nodes: composer_field(visual, nodes, FIELD),
                   "Mira composer not visible after keyboard check")
        result = wait_state(visual, guard, metric_readback,
                            "Complete current local badge and metric card not visible")
        same_device(visual)
        # Re-read after the device safety check; no stale earlier comparison.
        visual.insist(metric_readback(guard.app_visible(visual, visual.ui_xml())) == result,
                      "Metric card changed before screenshot")
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS, "Unexpected metric screenshot dimensions")
        (shots / "native-mira-metric.png").write_bytes(data)
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError,
            visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        diagnostic_metric(visual, shots)
        raise
    (shots / "native-mira-metric-actions.json").write_text(json.dumps({
        "syntheticFixture": True, "actualEmulator": visual.SERIAL, "offline": True,
        "typedCommand": PROMPT, "logicalDisplay": [390, 800],
        "observed": OBSERVED, "localBadge": BADGE, "metric": result, "parityClaim": False,
    }, ensure_ascii=False, indent=2) + "\n")


def compare_metric(visual, shots):
    for side in ("native", "web"):
        path = shots / f"{side}-mira-metric.png"
        visual.insist(path.is_file() and visual.png_size(path.read_bytes()) == visual.PIXELS,
                      "Missing exact metric screenshot")
    native = json.loads((shots / "native-mira-metric-actions.json").read_text())
    web = json.loads((shots / "web-mira-metric-actions.json").read_text())
    for item in (native, web):
        visual.insist(item.get("syntheticFixture") is True and item.get("typedCommand") == PROMPT
                      and item.get("observed") == OBSERVED and item.get("metric") == METRIC
                      and item.get("parityClaim") is False, "Missing actual matching local metric evidence")
    visual.insist(native.get("actualEmulator") == visual.SERIAL and native.get("offline") is True
                  and native.get("logicalDisplay") == [390, 800] and native.get("localBadge") == BADGE,
                  "Missing isolated native metric or local badge evidence")
    visual.insist(web.get("realAccount") is False and web.get("providerRequests") == 0
                  and type(web.get("providerRequests")) is int
                  and web.get("logicalViewport") == [390, 800],
                  "Missing isolated Web metric or zero provider-attempt evidence")
    (shots / "mira-metric-comparison.json").write_text(json.dumps({
        "pair": "local 1RM metric card", "pixelSizeEach": list(visual.PIXELS),
        "matchingMetric": native["metric"], "nativeLocalBadgeObserved": True,
        "webProviderRequests": 0, "samePrivateData": False, "parityClaim": False,
        "meaning": "Real typed deterministic 1RM estimate in both isolated UIs, not pixel parity or a measured personal best.",
    }, ensure_ascii=False, indent=2) + "\n")
