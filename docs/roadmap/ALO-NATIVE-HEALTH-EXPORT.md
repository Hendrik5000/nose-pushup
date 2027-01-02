# Native Health Connect: explicit workout export

NATIVE-SYS-12 remains open for physical Android acceptance. This patch implements a deliberately narrow native export path for an authenticated user's newly completed native workout.

- The existing Alo save and XP flow is unchanged. The native result displays the actual recorded time window including pauses. Only a v2 interval with both event-time zone offsets can be exported; older drafts are not backfilled.
- The user must explicitly confirm that the actual interval is written as a generic exercise session. Android 14+ then requests only WRITE_EXERCISE. Permission is checked again before the native foreground write. There is no automatic export, health read, provider call, database change or upload.
- Before and after the OS prompt, the current authenticated non-guest identity must match the result owner. A changed/unmounted result is rejected. No email, Alo account ID, repetitions, private notes, exercise label, or XP is included in the exported record.
- Each completed session UUID maps to one stable Health Connect client record ID and version 1. Retrying never creates a new client ID. Success is shown only when the native insert response identifies the stored record. The system may make the record available to other apps only under the user's Health Connect permissions.
- The isolated visual x86 emulator blocks WRITE_EXERCISE and replaces the exact reviewed native writer and JS adapter with inert stubs. APK guards reject its production marker; production ARM APK/AAB guards require it and the permission.

## Verification

Pure tests exercise actual endpoints, offsets, old invalid drafts, account switch, denied/revoked permission, no writing on an unconfirmed/stale result, and stable retry payloads. The isolated overlay and ZIP permission/marker checks are exercised locally; Android build and full CI run in GitHub.

Still requires a physical test: accept with a real, user-started workout; verify the generic interval in Health Connect, retry without duplication, inspect denied/revoked permission and guest/account change, and confirm the regular Alo workout save is unaffected. No real health data is used by automated tests.
