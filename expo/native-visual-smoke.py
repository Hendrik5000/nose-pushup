"""Opt-in, synthetic Android/Web visual smoke; never install a production APK."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from zipfile import ZipFile

APP_ID = "app.lovable.nosypushup.emulator"
SERIAL = "emulator-5554"
PIXELS = (780, 1600)
SCREENS = ("empty", "calculation", "training", "training-overview")


def insist(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def command(*args, timeout=30):
    return subprocess.check_output([str(arg) for arg in args], timeout=timeout)


def adb(*args, timeout=30):
    return command("adb", "-s", SERIAL, *args, timeout=timeout)


def shell(*args, timeout=30):
    return adb("shell", *args, timeout=timeout).decode().strip()


def install_succeeded(returncode, output):
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    return (
        returncode == 0
        and bool(lines)
        and lines[-1] == "Success"
        and not any(re.search(r"failure|error|failed", line, re.I) for line in lines)
    )


def redacted_install_transcript(output):
    """Report only known adb statuses and standardized failure codes, never paths or raw text."""
    if isinstance(output, bytes):
        output = output.decode("utf8", errors="replace")
    lines = [line.strip() for line in (output or "").splitlines() if line.strip()]
    if len(lines) > 12:
        lines = lines[:6] + ["[truncated]"] + lines[-6:]
    safe = []
    for line in lines:
        if line in ("Performing Streamed Install", "Performing Push Install", "Success", "[truncated]"):
            safe.append(line)
            continue
        code = re.search(r"\bINSTALL_(?:FAILED|PARSE_FAILED)_[A-Z0-9_]{1,60}\b", line)
        if code:
            safe.append(f"[install status {code.group()}]")
        elif re.search(r"failure|error|failed", line, re.I):
            safe.append("[redacted install error]")
        else:
            safe.append("[redacted install diagnostic]")
    return "\n".join(safe) or "[no install transcript]"


def isolated_package_path(output):
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    if len(lines) != 1:
        return False
    line = lines[0]
    if any(part in (".", "..") for part in line.split("/")):
        return False
    # Fresh non-system standalone APK packages are installed under /data/app.
    # Require the exact isolated application ID's install directory and base APK.
    return bool(re.fullmatch(
        r"package:/data/app/(?:[A-Za-z0-9._~+=-]+/)*"
        + re.escape(APP_ID)
        + r"-[A-Za-z0-9._~+=-]+/base\.apk",
        line,
    ))


def install_isolated(apk):
    """Install once into the already checked fresh CI emulator; no replace or uninstall."""
    try:
        result = subprocess.run(
            ["adb", "-s", SERIAL, "install", str(apk)],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=90,
            check=False,
            text=True,
            encoding="utf8",
            errors="replace",
        )
    except subprocess.TimeoutExpired as failure:
        print("adb install timed out:\n" + redacted_install_transcript(failure.stdout))
        raise RuntimeError("APK install timed out; no retry") from None
    print(f"adb install exit {result.returncode}:\n" + redacted_install_transcript(result.stdout))
    insist(install_succeeded(result.returncode, result.stdout), "APK install did not succeed")
    insist(
        shell("pm", "list", "packages", APP_ID) == "package:" + APP_ID,
        "Expected exact isolated package after install",
    )
    insist(isolated_package_path(shell("pm", "path", APP_ID)), "Expected installed isolated base APK")
    print("Verified installed isolated emulator application ID and base APK path")


def metadata(root):
    info = json.loads((root / "build-info.json").read_text())
    apk_files = list(root.glob("*.apk"))
    insist(len(apk_files) == 1, "Exactly one isolated APK required")
    apk = apk_files[0]
    insist(info["package"] == APP_ID and info["abi"] == "x86_64", "Not the isolated emulator package")
    insist(info["offlineFixture"] is True and info["productionRelease"] is False, "Production package refused")
    insist(re.fullmatch(r"[a-f0-9]{40}", info["sourceCommit"]), "Invalid source commit")
    insist(re.fullmatch(r"\d+\.\d+\.\d+-emulator\.\d+", info["versionName"]), "Invalid emulator version")
    insist(isinstance(info["versionCode"], int) and 40000001 <= info["versionCode"] <= 49999999, "Invalid isolated version code")
    insist(apk.name == f"Alo-Emulator-{info['versionName']}-x86_64.apk", "Unexpected artifact filename")
    insist(hashlib.sha256(apk.read_bytes()).hexdigest() == info["sha256"], "APK digest mismatch")
    return info, apk


def verify(root, tools):
    insist(__debug__, "APK verifier requires enabled Python assertions")
    info, apk = metadata(root)
    spec = importlib.util.spec_from_file_location(
        "verify_emulator_apk", Path(__file__).with_name("verify-emulator-apk.py")
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    certificate = command(tools / "apksigner", "verify", "--verbose", "--print-certs", apk).decode()
    insist("CN=Android Debug" in certificate, "Expected isolated test signing certificate")
    aapt = tools / "aapt"
    module.check_badging(module.run_aapt(aapt, "dump", "badging", apk), info["versionName"], info["versionCode"])
    module.check_permissions(module.run_aapt(aapt, "dump", "permissions", apk), module.MANDATORY_BLOCKED)
    module.check_activity_deeplinks(module.run_aapt(aapt, "dump", "xmltree", apk, "AndroidManifest.xml"))
    # The producer's successful workflow matched this exact digest to its
    # generated bundle. Here independently recheck the APK's actual contents.
    with ZipFile(apk) as archive:
        bundle = archive.read("assets/index.android.bundle")
    module.check_zip(apk, bundle)
    print(info["sourceCommit"])


def png_size(data):
    insist(len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", "Not a PNG screenshot")
    return struct.unpack(">II", data[16:24])


def screenshot(root, name):
    data = adb("exec-out", "screencap", "-p")
    insist(png_size(data) == PIXELS, "Unexpected emulator screenshot dimensions")
    (root / f"native-spotlight-{name}.png").write_bytes(data)


def nodes(xml):
    return list(ET.fromstring(xml).iter("node"))


def point(node):
    bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
    if not bounds:
        return None
    left, top, right, bottom = map(int, bounds.groups())
    if not (0 <= left < right <= PIXELS[0] and 0 <= top < bottom <= PIXELS[1]):
        return None
    return (left + right) // 2, (top + bottom) // 2


def matching_nodes(xml, label):
    return [
        node for node in nodes(xml)
        if label in (node.attrib.get("text"), node.attrib.get("content-desc"))
        and node.attrib.get("visible-to-user") != "false"
        and point(node) is not None
    ]


def ui_xml():
    # UiAutomator can print a failure while exiting successfully. Never let a
    # failed dump accidentally reuse the preceding screen. This path is a
    # temporary file created by our isolated CI emulator, never a user file.
    location = "/sdcard/alo-visual-review.xml"
    for attempt in range(3):
        try:
            shell("rm", "-f", location, timeout=4)
            receipt = shell("uiautomator", "dump", location, timeout=12)
            if "error" in receipt.lower() or location not in receipt:
                raise ET.ParseError("Fresh hierarchy not produced")
            data = adb("exec-out", "cat", location, timeout=5)
            root = ET.fromstring(data)
            if root.tag != "hierarchy" or root.find(".//node") is None:
                raise ET.ParseError("Empty UI hierarchy")
            return data
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
            if attempt != 2:
                time.sleep(0.35)
    raise ET.ParseError("Fresh isolated emulator hierarchy not available")


def expect_label(label, tap=False, timeout=35):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            matches = matching_nodes(ui_xml(), label)
            if matches:
                if tap:
                    # Prefer the exact accessible clickable target. If a
                    # framework exposes a text child, its center is still
                    # inside the observed visible button, never guessed.
                    clickable = [n for n in matches if n.attrib.get("clickable") == "true"]
                    chosen = clickable or matches
                    insist(len(chosen) == 1, f"Ambiguous UI label: {label}")
                    x, y = point(chosen[0])
                    shell("input", "tap", str(x), str(y))
                return
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError(f"Native UI label not observed: {label}")


def training_results_current(xml):
    field = [node for node in matching_nodes(xml, "Überall suchen")
             if node.attrib.get("class") == "android.widget.EditText"
             and node.attrib.get("text") == "Training"]
    stale = any(matching_nodes(xml, label) for label in (
        "Sofortergebnis", "Ergebnis kopieren", "Ergebnis kopiert.", "= 4",
    ))
    return len(field) == 1 and bool(matching_nodes(xml, "Training öffnen")) and not stale


def expect_training_results(timeout=35):
    """Wait for the edited search and absence of the old calculation/copy feedback."""
    deadline = time.monotonic() + timeout
    previous = False
    while time.monotonic() < deadline:
        try:
            current = training_results_current(ui_xml())
            if current and previous:
                return
            previous = current
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
            previous = False
        time.sleep(0.35)
    raise RuntimeError("Training query did not replace the previous Spotlight result")


def ime_visibility(output):
    """Read only the AOSP IME status; never retain or log the dump."""
    values = re.findall(r"(?m)^\s*mInputShown=(true|false)\s*$", output)
    return values[0] == "true" if len(values) == 1 else None


def stable_ime_visibility(expected=None, timeout=8):
    deadline = time.monotonic() + timeout
    previous = None
    while time.monotonic() < deadline:
        try:
            status = ime_visibility(shell("dumpsys", "input_method", timeout=4))
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            status = None
        if status is not None and status == previous and (expected is None or status == expected):
            return status
        previous = status
        time.sleep(0.35)
    raise RuntimeError("IME visibility could not be verified; no further Back action")


def hide_spotlight_keyboard():
    # AVD may have a hardware keyboard: autofocus does not imply a visible IME.
    # Back on an already hidden IME closes Spotlight.
    shown = stable_ime_visibility()
    print("Spotlight software keyboard " + ("visible" if shown else "already hidden"))
    if shown:
        shell("input", "keyevent", "4")
        stable_ime_visibility(expected=False)
    expect_label("Spotlight schließen")


def diagnostic_spotlight(shots):
    """At most one distinctly named synthetic failure image; never acceptance."""
    try:
        # Only the already verified fresh offline test app and AOSP system UI/IME.
        # Never persist raw XML or labels.
        packages = {
            node.attrib.get("package") for node in nodes(ui_xml())
            if point(node) is not None and node.attrib.get("visible-to-user") != "false"
        }
        if APP_ID not in packages or not packages <= {
            APP_ID, "android", "com.android.systemui", "com.android.inputmethod.latin"
        }:
            return
        if shell("settings", "get", "global", "airplane_mode_on") != "1":
            return
        data = adb("exec-out", "screencap", "-p")
        if png_size(data) == PIXELS and len(data) <= 8_000_000:
            (shots / "diagnostic-spotlight-failure.png").write_bytes(data)
            print("Synthetic failure diagnostic only, not screenshot-pair acceptance")
    except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError, OSError):
        # Keep the original assertion failure.
        return


STARTUP_SYSTEM_PACKAGES = {
    "android", "com.android.systemui", "com.android.launcher3",
    "com.google.android.apps.nexuslauncher", "com.android.inputmethod.latin",
}


def startup_packages(xml):
    packages = {node.attrib.get("package") for node in nodes(xml)
                if point(node) is not None and node.attrib.get("visible-to-user") != "false"}
    if not packages or not packages <= {APP_ID, *STARTUP_SYSTEM_PACKAGES}:
        return None
    return {"appVisible": APP_ID in packages,
            "launcherVisible": bool(packages & {"com.android.launcher3", "com.google.android.apps.nexuslauncher"}),
            "systemVisible": bool(packages & {"android", "com.android.systemui"})}


def startup_crash_lines(log):
    """Only the isolated app's AndroidRuntime crash, bounded and redacted."""
    lines = []
    pid = None
    pattern = re.compile(r"^[EWF]/AndroidRuntime\(\s*(\d+)\):\s*(.*)$")
    for line in log.splitlines():
        match = pattern.match(line)
        if not match:
            continue
        actor, message = match.groups()
        if message.startswith("Process: "):
            if re.fullmatch(r"Process: " + re.escape(APP_ID) + r", PID: " + actor, message):
                pid, lines = actor, []
            elif actor == pid:
                pid = None
            continue
        if actor != pid or len(lines) >= 20:
            continue
        if not re.match(r"(?:[a-zA-Z_$][\w.$]*?(?:Exception|Error|Throwable):|Caused by: |at [\w.$]+\()", message):
            continue
        message = re.sub(r"https?://\S+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|[A-Za-z0-9_=-]{32,}", "[redacted]", message)
        lines.append(message[:220])
    return lines


def diagnostic_startup(shots, phase):
    """Failure-only evidence on a freshly verified synthetic CI emulator."""
    try:
        # Never collect from an unrelated device, installed production build,
        # network-connected fixture or a screen belonging to another app.
        connected = command("adb", "devices").decode().splitlines()[1:]
        if ([row.split() for row in connected if row.strip()] != [[SERIAL, "device"]]
                or shell("getprop", "ro.kernel.qemu") != "1"
                or shell("settings", "get", "global", "airplane_mode_on") != "1"
                or not isolated_package_path(shell("pm", "path", APP_ID))):
            return
        state = {"phase": phase, "failureOnly": True, "parityClaim": False}
        try:
            visible = startup_packages(ui_xml())
        except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
            visible = None
        state["visible"] = visible
        try:
            raw = shell("logcat", "-b", "crash", "-d", "-t", "100", "-v", "brief", timeout=10)
            state["ownCrash"] = startup_crash_lines(raw)
        except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            state["ownCrash"] = []
        (shots / "diagnostic-startup-failure.json").write_text(json.dumps(state, indent=2) + "\n")
        if visible is not None:
            data = adb("exec-out", "screencap", "-p")
            if png_size(data) == PIXELS and len(data) <= 8_000_000:
                (shots / "diagnostic-startup-failure.png").write_bytes(data)
        print("Isolated startup failure diagnostic only; no successful UI proof")
    except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError, OSError):
        # Never mask the original failure or retry/install/launch again.
        return


def wait_boot():
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        try:
            if shell("getprop", "sys.boot_completed", timeout=6) == "1":
                break
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            pass
        time.sleep(2)
    else:
        raise RuntimeError("Fresh x86_64 emulator did not boot; no visual acceptance")
    connected = command("adb", "devices").decode().splitlines()[1:]
    insist([row.split() for row in connected if row.strip()] == [[SERIAL, "device"]], "Only fresh CI emulator may be connected")
    insist(shell("getprop", "ro.kernel.qemu") == "1", "Not an emulator")
    insist(shell("getprop", "ro.product.cpu.abi") == "x86_64", "Unexpected device architecture")


def capture(root, shots):
    insist(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_OS") == "Linux"
           and os.environ.get("RUNNER_ARCH") == "X64" and os.access("/dev/kvm", os.R_OK | os.W_OK),
           "Capture requires the fresh standard CI KVM runner; no local device")
    verify(root, Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0")
    _, apk = metadata(root)
    wait_boot()
    shell("cmd", "connectivity", "airplane-mode", "enable")
    shell("svc", "wifi", "disable")
    shell("svc", "data", "disable")
    insist(shell("settings", "get", "global", "airplane_mode_on") == "1", "Emulator not offline")
    shell("wm", "size", "780x1600")
    shell("wm", "density", "320")
    insist("780x1600" in shell("wm", "size") and "320" in shell("wm", "density"), "Wrong logical viewport")
    shell("settings", "put", "system", "font_scale", "1.0")
    for setting in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"):
        shell("settings", "put", "global", setting, "0")
    shell("cmd", "uimode", "night", "yes")
    shell("input", "keyevent", "82")
    existing = shell("pm", "list", "packages", APP_ID)
    insist(not existing, "Expected fresh emulator without an existing package")
    install_isolated(apk)
    component = shell("cmd", "package", "resolve-activity", "--brief", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER", "-p", APP_ID).splitlines()[-1]
    insist(component in (
        APP_ID + "/app.lovable.nosypushup.MainActivity",
        APP_ID + "/.MainActivity",
    ), "Unexpected isolated launcher")
    phase = "launch"
    try:
        shell("am", "start", "-n", component)
        for phase, label in (
            ("offline-menu", "Offline-UI-Vorschau öffnen"),
            ("fixture-badge", "Markierung für Screenshot ausblenden"),
            ("library", "App-Bibliothek"),
            ("spotlight", "Überall suchen"),
        ):
            expect_label(label, tap=True)
    except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
        diagnostic_startup(shots, phase)
        raise
    try:
        expect_label("Spotlight schließen")
        hide_spotlight_keyboard()
        expect_label("Nach 2+2 suchen")
        screenshot(shots, "empty")
        expect_label("Nach 2+2 suchen", tap=True)
        expect_label("Sofortergebnis")
        expect_label("= 4")
        hide_spotlight_keyboard()
        screenshot(shots, "calculation")
        expect_label("Ergebnis kopieren", tap=True)
        expect_label("Ergebnis kopiert.")
        expect_label("Suche zurücksetzen", tap=True)
        expect_label("Nach Training suchen", tap=True)
        # New direct action rows place the genuine Training result further down.
        # Dismiss only an observed software IME before checking the result.
        hide_spotlight_keyboard()
        expect_label("Training öffnen")
        expect_training_results()
        screenshot(shots, "training")
        expect_label("Training öffnen", tap=True)
        expect_label("Heute trainieren")
        expect_label("100 Wiederholungen bis zum Tagesziel")
        expect_label("0 von 100 Liegestützen heute")
        screenshot(shots, "training-overview")
    except (RuntimeError, subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
        diagnostic_spotlight(shots)
        raise
    (shots / "native-actions.json").write_text(json.dumps({
        "package": APP_ID,
        "offline": True,
        "syntheticFixture": True,
        "actualEmulator": SERIAL,
        "logicalDisplay": [390, 800],
        "pixelDisplay": list(PIXELS),
        "observed": ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"],
        "trainingOverviewFixture": "daily-goal100-done0-best20",
        "trainingOverviewVerified": True,
        "parityClaim": False,
    }, indent=2) + "\n")


def compare(shots):
    for screen in SCREENS:
        for platform in ("native", "web"):
            name = shots / f"{platform}-spotlight-{screen}.png"
            insist(name.is_file() and png_size(name.read_bytes()) == PIXELS, f"Missing or mismatched viewport: {name.name}")
    native = json.loads((shots / "native-actions.json").read_text())
    web = json.loads((shots / "web-actions.json").read_text())
    insist(native.get("package") == APP_ID and native.get("offline") is True
           and native.get("syntheticFixture") is True and native.get("actualEmulator") == SERIAL
           and native.get("logicalDisplay") == [390, 800] and native.get("parityClaim") is False
           and native.get("observed") == ["open Spotlight", "2+2 = 4", "native clipboard confirmation", "open Training"],
           "Missing verified native action evidence")
    insist(web.get("syntheticFixture") is True and web.get("realAccount") is False
           and web.get("logicalViewport") == [390, 800] and web.get("parityClaim") is False
           and web.get("observed") == ["open Spotlight", "2+2 = 4", "Training local results"],
           "Missing verified web action evidence")
    insist(native.get("trainingOverviewFixture") == web.get("trainingOverviewFixture") == "daily-goal100-done0-best20"
           and native.get("trainingOverviewVerified") is True and web.get("trainingOverviewVerified") is True,
           "Missing matching native and Web training overview evidence")
    (shots / "comparison.json").write_text(json.dumps({
        "pairs": list(SCREENS),
        "logicalOuterViewport": [390, 800],
        "pixelSizeEach": list(PIXELS),
        "meaning": "Real native and isolated browser screenshots, not pixel parity. Native system bars consume some outer viewport. Visual differences need human review.",
        "samePrivateData": False,
        "realAccountOrNetwork": False,
        "parityClaim": False,
    }, indent=2) + "\n")


def load_news_helper():
    spec = importlib.util.spec_from_file_location(
        "native_news_visual", Path(__file__).with_name("native-news-visual.py")
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_metric_helper():
    spec = importlib.util.spec_from_file_location(
        "native_mira_metric_visual", Path(__file__).with_name("native-mira-metric-visual.py")
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_app_surfaces_helper():
    spec = importlib.util.spec_from_file_location(
        "native_app_surfaces_visual", Path(__file__).with_name("native-app-surfaces-visual.py")
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_games_helper():
    spec = importlib.util.spec_from_file_location(
        "native_games_visual", Path(__file__).with_name("native-games-visual.py")
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("verify", "capture", "compare"))
    parser.add_argument("root", type=Path)
    parser.add_argument("other", type=Path, nargs="?")
    optional = parser.add_mutually_exclusive_group()
    optional.add_argument("--include-news", action="store_true", help="Also capture or compare News in the same isolated run")
    optional.add_argument("--include-mira-metric", action="store_true", help="Also capture one local Mira metric card in the same isolated run")
    optional.add_argument("--include-app-surfaces", action="store_true", help="Also capture Library, Nexus and Settings in the same isolated run")
    optional.add_argument("--include-games", action="store_true", help="Capture actual native game interactions and isolated Web catalog")
    parser.add_argument("--include-mira-read-aloud", action="store_true", help="Explicitly test native read-aloud callbacks after the synthetic metric and copy")
    args = parser.parse_args()
    if args.include_mira_read_aloud and not args.include_mira_metric:
        parser.error("Read-aloud requires explicit metric capture")
    if (args.include_news or args.include_mira_metric or args.include_app_surfaces or args.include_games) and args.mode == "verify":
        parser.error("Optional captures are only for capture or compare")
    if args.mode == "verify":
        insist(args.other is not None, "Android build tools required")
        verify(args.root, args.other)
    elif args.mode == "capture":
        insist(args.other is not None, "Screenshot directory required")
        # The existing shell has already verified the standard host/KVM and
        # launched the isolated AVD; this optional preflight runs before the
        # baseline wait_boot/capture while KVM access is still available.
        news = load_news_helper() if args.include_news or args.include_mira_metric or args.include_app_surfaces or args.include_games else None
        metric = load_metric_helper() if args.include_mira_metric else None
        permit = news.preflight_news(sys.modules[__name__]) if news is not None else None
        capture(args.root, args.other)
        if args.include_news:
            news.capture_news(sys.modules[__name__], args.other, permit)
        elif args.include_app_surfaces:
            load_app_surfaces_helper().capture_surfaces(sys.modules[__name__], args.other, news, permit)
        elif args.include_games:
            load_games_helper().capture_games(sys.modules[__name__], args.other, news, load_app_surfaces_helper(), permit)
        elif metric is not None:
            if args.include_mira_read_aloud:
                metric.capture_metric(sys.modules[__name__], args.other, news, permit,
                                      include_read_aloud=True)
            else:
                metric.capture_metric(sys.modules[__name__], args.other, news, permit)
    else:
        compare(args.root)
        if args.include_news:
            load_news_helper().compare_news(sys.modules[__name__], args.root)
        elif args.include_app_surfaces:
            load_app_surfaces_helper().compare_surfaces(sys.modules[__name__], args.root)
        elif args.include_games:
            load_games_helper().compare_games(sys.modules[__name__], args.root, load_app_surfaces_helper())
        elif args.include_mira_metric:
            metric = load_metric_helper()
            metric.compare_metric(sys.modules[__name__], args.root)
            if args.include_mira_read_aloud:
                metric.compare_read_aloud(sys.modules[__name__], args.root)


if __name__ == "__main__":
    main()
