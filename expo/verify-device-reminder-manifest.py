"""Check the real ARM64 APK receiver declaration, independently of Expo config."""
import re

RECEIVER = "AloDeviceReminderReceiver"


def check_device_reminder_manifest(xml, permissions):
    blocks = []
    lines = xml.splitlines()
    for i, line in enumerate(lines):
        match = re.match(r"^(\s*)E:\s+receiver(?:\s|$)", line)
        if not match:
            continue
        indent = len(match.group(1))
        block = []
        for child in lines[i + 1:]:
            if child.strip() and len(child) - len(child.lstrip()) <= indent:
                break
            block.append(child)
        if any(RECEIVER in entry and "android:name" in entry for entry in block):
            blocks.append(block)
    assert len(blocks) == 1, "Exactly one explicit device reminder receiver is required"
    block = "\n".join(blocks[0])
    assert re.search(r'android:name(?:\([^)]*\))?="(?:app\.lovable\.nosypushup\.)?\.?AloDeviceReminderReceiver"', block), "Unexpected reminder receiver class"
    assert re.search(r"android:exported(?:\([^)]*\))?=(?:(?:\(type 0x12\))?0x0|false)(?:\s|$)", block), "Reminder receiver must be non-exported"
    assert "E: intent-filter" not in block, "No external/boot receiver filter allowed"
    for permission in ("android.permission.SCHEDULE_EXACT_ALARM", "android.permission.USE_EXACT_ALARM"):
        assert permission not in permissions, "Device reminder must not request exact alarms"
