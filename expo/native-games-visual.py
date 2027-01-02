"""Opt-in AOSP offline game interactions; only the real Web catalog is compared.

No game document is requested from a protected Web endpoint. Play and locally
record progress only in the existing synthetic Android emulator fixture.
"""
import hashlib
import json
import re
import time

SCREENS = ("catalog", "chess", "kupferkern", "grid-defense", "neon-starfighter")
TITLES = ("Grid Defense", "Kupferkern", "Neon Starfighter", "Alo Schach")
OBSERVED = ["open native Games catalog", "chess e2 to e4", "rotate one Kupferkern tile",
            "place Grid Defense tower and start wave", "start Neon Starfighter mission, swipe field, pause"]
WEB_OBSERVED = ["open Web Games catalog", "four shared games plus deferred Neonhain listed"]


def unique(visible, pattern, clickable=True):
    matches = {id(node): (label, node) for label, _, node in visible
               if re.fullmatch(pattern, label) and node.attrib.get("enabled") != "false"
               and (not clickable or node.attrib.get("clickable") == "true")}
    return next(iter(matches.values())) if len(matches) == 1 else None


def visible_nodes(visual, news, surfaces):
    xml = visual.ui_xml()
    visual.insist(surfaces.visible_canvas(visual, xml), "Only the isolated app canvas is permitted")
    return xml, news.app_visible(visual, xml)


def wait(visual, news, surfaces, condition, message):
    for attempt in range(12):
        _, visible = visible_nodes(visual, news, surfaces)
        result = condition(visible)
        if result:
            return result
        if attempt != 11:
            time.sleep(0.35)
    raise RuntimeError(message)


def seek(visual, news, surfaces, pattern, direction="down", steps=6):
    for attempt in range(steps + 1):
        xml, visible = visible_nodes(visual, news, surfaces)
        target = unique(visible, pattern)
        if target:
            return target
        if attempt == steps:
            break
        left, top, right, bottom = news.scroll_bounds(visual, xml)
        x = (left + right) // 2
        distance = min((bottom - top) // 3, 300)
        y = top + (bottom - top) * (3 if direction == "down" else 1) // 4
        visual.shell("input", "swipe", str(x), str(y), str(x), str(y + (-distance if direction == "down" else distance)), "350")
        time.sleep(0.35)
    raise RuntimeError("Observed unique native game control missing: " + pattern)


def tap(visual, target):
    _, node = target
    point = visual.point(node)
    visual.insist(point is not None, "Game control must be inside visible app bounds")
    visual.shell("input", "tap", str(point[0]), str(point[1]))


def game_labels(visible, labels):
    found = {value for value, _, _ in visible}
    return all(label in found for label in labels)


def chess_status(visible, side, plies):
    # React Native flattens the status and the adjacent half-move count into
    # one accessibility text node. Require both, not a loose substring.
    return game_labels(visible, (f"{side} am Zug · {plies} {'Halbzug' if plies == 1 else 'Halbzüge'}",))


STAR_FIELD = r"Spielfeld, Schiff mit Finger bewegen; Position (\d{1,2}) %, (\d{1,2}) %"


def starfighter_field(visible):
    target = unique(visible, STAR_FIELD, clickable=False)
    if not target or not game_labels(visible, ("Pause", "Weiter")):
        return None
    match = re.fullmatch(STAR_FIELD, target[0])
    x, y = map(int, match.groups())
    return (target[1], [x, y]) if 5 <= x <= 95 and 18 <= y <= 92 else None


def starfighter_moved(before, after):
    return (before == [50, 84] and isinstance(after, list) and len(after) == 2
            and all(type(n) is int for n in after) and 65 <= after[0] <= 95
            and 50 <= after[1] <= 92)


def focused_game_identity(dump, package):
    if not isinstance(dump, str) or not re.fullmatch(r"[a-z0-9.]+", package):
        return None
    focused = re.findall(r"^\s*mCurrentFocus=Window\{(\S+)\s+[^\n]*?\bu\d+\s+([^\s}]+)[^\n}]*\}\s*$",
                         dump, flags=re.MULTILINE)
    if len(focused) != 1:
        return None
    token, component = focused[0]
    return token if component == package or component.startswith(package + "/") else None


def require_active_game_window(visual, expected=None, changed_from=None):
    # A running SVG game may never give UiAutomator an idle hierarchy. Send
    # only a normal Android Back / touch input to the already verified app's
    # own window, then require a fresh paused hierarchy and actual game state.
    # This never relaxes the offline or screenshot acceptance predicates.
    visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
                  and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)),
                  "Active isolated game package not confirmed")
    for attempt in range(8 if changed_from else 1):
        token = focused_game_identity(visual.shell("dumpsys", "window"), visual.APP_ID)
        if token and (expected is None or token == expected) and (changed_from is None or token != changed_from):
            return token
        if changed_from and attempt < 7:
            time.sleep(0.25)
    raise RuntimeError("Active isolated game window not confirmed")


def capture_games(visual, shots, news, surfaces, permit):
    news.consume_news_preflight(visual, permit)
    proof = json.loads((shots / "native-actions.json").read_text())
    visual.insist(surfaces.same_run(visual, proof), "Same isolated Spotlight run required")
    head = surfaces.source_head(shots)
    visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1"
                  and visual.isolated_package_path(visual.shell("pm", "path", visual.APP_ID)), "Offline fixture required")
    visual.insist("780x1600" in visual.shell("wm", "size") and "320" in visual.shell("wm", "density"), "Unexpected game viewport")
    digests = {}

    def shot(name, condition):
        visual.insist(not visual.stable_ime_visibility(), "IME must be hidden before game capture")
        _, visible = visible_nodes(visual, news, surfaces)
        visual.insist(condition(visible), "Expected actual game state before capture: " + name)
        visual.insist(visual.shell("settings", "get", "global", "airplane_mode_on") == "1", "Emulator left offline mode")
        data = visual.adb("exec-out", "screencap", "-p")
        visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000, "Unexpected game screenshot")
        (shots / f"native-games-{name}.png").write_bytes(data)
        digests[name] = hashlib.sha256(data).hexdigest()

    def wait_labels(*labels):
        return wait(visual, news, surfaces, lambda v: game_labels(v, labels), "Game labels missing: " + ", ".join(labels))

    def exact(label, direction="down"):
        return seek(visual, news, surfaces, re.escape(label), direction)

    def shelf():
        tap(visual, exact("Alle Spiele", "up"))
        wait_labels("Alo-Spiele")

    try:
        surfaces.library_top(visual, news)
        tap(visual, exact("Spiele öffnen"))
        wait_labels("Alo-Spiele", "Grid Defense", "Kupferkern")
        shot("catalog", lambda v: game_labels(v, ("Alo-Spiele", "Grid Defense", "Kupferkern")))
        # Fresh synthetic match. Verify both the legal target and the moved piece.
        tap(visual, exact("Alo Schach"))
        exact("Alle Spiele", "up")
        wait(visual, news, surfaces, lambda v: game_labels(v, ("Alo Schach",)) and chess_status(v, "Weiß", 0), "Fresh chess turn and half-move status missing")
        tap(visual, exact("e2 Weiß Bauer"))
        tap(visual, exact("e4 Zielfeld"))
        wait(visual, news, surfaces, lambda v: chess_status(v, "Schwarz", 1) and game_labels(v, ("e4 Weiß Bauer",)), "Chess move not confirmed")
        shot("chess", lambda v: chess_status(v, "Schwarz", 1) and game_labels(v, ("e4 Weiß Bauer",)))
        shelf()

        tap(visual, exact("Kupferkern"))
        wait_labels("Kupferkern", "0 Züge")
        tile_pattern = r"(?:Gerade Leitung|Eckleitung|Abzweig) in Zeile 3, Spalte 2 drehen; Ausgänge .+"
        first = seek(visual, news, surfaces, tile_pattern)
        tap(visual, first)
        changed = wait(visual, news, surfaces, lambda v: unique(v, tile_pattern) if game_labels(v, ("1 Zug",)) and unique(v, tile_pattern) and unique(v, tile_pattern)[0] != first[0] else None, "Kupferkern turn did not change actual tile and move count")
        visual.insist(changed[0] != first[0], "Tile ports must change")
        shot("kupferkern", lambda v: game_labels(v, ("1 Zug",)) and unique(v, tile_pattern) is not None)
        shelf()

        tap(visual, exact("Grid Defense"))
        wait_labels("Grid Defense")
        tap(visual, exact("Impulsturm, kostet 70 Credits"))
        tap(visual, exact("Reihe 4, Feld 3: frei", "up"))
        wait_labels("Reihe 4, Feld 3: Impulsturm")
        shot("grid-defense", lambda v: game_labels(v, ("Reihe 4, Feld 3: Impulsturm",)))
        tap(visual, exact("Welle starten"))
        wait_labels("Welle läuft")
        # Exit the session via existing navigation rather than saving or using
        # any external service; the synthetic game can have local history.
        shelf()

        tap(visual, exact("Neon Starfighter"))
        wait_labels("Neon Starfighter")
        hangar_window = require_active_game_window(visual)
        tap(visual, exact("Mission starten"))
        # The actual running game animates at 32ms intervals. Accessibility
        # hierarchy acquisition timed out in run #55. Android Back is a real
        # game pause action, allowing an observed stable field and position.
        time.sleep(0.7)
        game_window = require_active_game_window(visual, changed_from=hangar_window)
        visual.shell("input", "keyevent", "4")
        field, before = wait(visual, news, surfaces, starfighter_field, "Paused Starfighter field missing")
        visual.insist(before == [50, 84], "Fresh Starfighter position differs")
        left, top, right, bottom = map(int, re.findall(r"\d+", field.attrib["bounds"]))
        visual.insist(right-left >= 240 and bottom-top >= 300, "Observed Starfighter field is too small")
        # Resume through the real visible button. Swipe inside the observed
        # field, and pause again without attempting to dump a moving hierarchy.
        tap(visual, exact("Weiter"))
        time.sleep(0.25)
        require_active_game_window(visual, expected=game_window)
        x, y = left+(right-left)//2, top+3*(bottom-top)//4
        visual.shell("input", "swipe", str(x), str(y), str(left+3*(right-left)//4), str(y), "450")
        require_active_game_window(visual, expected=game_window)
        visual.shell("input", "keyevent", "4")
        _, after = wait(visual, news, surfaces, starfighter_field, "Starfighter did not pause after the swipe")
        visual.insist(starfighter_moved(before, after), "Actual Starfighter ship position did not change")
        shot("neon-starfighter", lambda v: starfighter_field(v) is not None and starfighter_field(v)[1] == after)
    except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError, visual.subprocess.TimeoutExpired, visual.ET.ParseError):
        # Save only one failure view of this already verified offline fixture.
        # This is never included in an acceptance receipt.
        try:
            _, visible = visible_nodes(visual, news, surfaces)
            if visual.shell("settings", "get", "global", "airplane_mode_on") == "1":
                data = visual.adb("exec-out", "screencap", "-p")
                if visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000:
                    (shots / "diagnostic-games-failure.png").write_bytes(data)
                    (shots / "diagnostic-games-labels.json").write_text(json.dumps(sorted({label for label, _, _ in visible}), ensure_ascii=False))
        except (RuntimeError, ValueError, OSError, visual.subprocess.CalledProcessError, visual.subprocess.TimeoutExpired, visual.ET.ParseError):
            surfaces.diagnostic_surfaces(visual, shots)
        raise

    (shots / "native-games-actions.json").write_text(json.dumps({
        "package": visual.APP_ID, "actualEmulator": visual.SERIAL, "offline": True,
        "syntheticFixture": True, "realAccount": False, "syntheticGameProgressWrites": True,
        "providerRequests": 0, "sourceHead": head, "logicalDisplay": [390,800], "pixelDisplay": list(visual.PIXELS),
        "observed": OBSERVED, "starfighterPosition": {"before": before, "after": after},
        "sha256": digests, "parityClaim": False,
    }, ensure_ascii=False, indent=2)+"\n")


def valid_evidence(visual, native, web, head, native_digests, web_digest):
    return (native.get("package") == visual.APP_ID and native.get("actualEmulator") == visual.SERIAL
            and native.get("offline") is True and native.get("syntheticGameProgressWrites") is True
            and native.get("logicalDisplay") == [390,800] and native.get("pixelDisplay") == list(visual.PIXELS)
            and web.get("logicalViewport") == [390,800] and web.get("pixelSize") == list(visual.PIXELS)
            and native.get("observed") == OBSERVED and web.get("observed") == WEB_OBSERVED
            and isinstance(native.get("starfighterPosition"), dict)
            and starfighter_moved(native["starfighterPosition"].get("before"), native["starfighterPosition"].get("after"))
            and all(p.get("syntheticFixture") is True and p.get("realAccount") is False
                    and p.get("sourceHead") == head and p.get("parityClaim") is False
                    and type(p.get("providerRequests")) is int and p.get("providerRequests") == 0 for p in (native,web))
            and set(native_digests) == set(SCREENS) and native.get("sha256") == native_digests
            and web.get("sha256") == web_digest)


def compare_games(visual, shots, surfaces):
    def digest(path):
        data = path.read_bytes()
        visual.insist(visual.png_size(data) == visual.PIXELS and len(data) <= 8_000_000, "Unexpected game screenshot: " + path.name)
        return hashlib.sha256(data).hexdigest()
    native_digests = {name: digest(shots / f"native-games-{name}.png") for name in SCREENS}
    web_digest = digest(shots / "web-games-catalog.png")
    native = json.loads((shots / "native-games-actions.json").read_text())
    web = json.loads((shots / "web-games-actions.json").read_text())
    visual.insist(valid_evidence(visual,native,web,surfaces.source_head(shots),native_digests,web_digest), "Missing actual game evidence")
    (shots / "games-comparison.json").write_text(json.dumps({
        "pairs": ["catalog"], "nativeOnly": list(SCREENS[1:]), "sourceHead": surfaces.source_head(shots),
        "meaning": "Actual isolated Android game actions and actual Web catalog; no Web in-game images, no complete game or pixel parity. Neonhain deferred. Synthetic local progress only.", "parityClaim": False,
        "starfighterPosition": native["starfighterPosition"],
        "sha256": {"native":native_digests,"web":web_digest},
    }, ensure_ascii=False, indent=2)+"\n")

