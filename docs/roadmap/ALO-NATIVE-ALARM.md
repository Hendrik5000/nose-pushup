# Native Wecker — first actual app and Android clock integration

The missing Wecker now has its own native screen in the Library, Spotlight quick access/search, Marketplace and the App settings catalogue. It uses the original Web weekday order, group presets, wake-time/next-date/sleep advice and sky calculation with exact pure-source checks. The time controls are touch and TalkBack-adjustable, and the sky is native SVG/gradient art drawn from Alo's own Web design. A device-local encrypted draft is saved only by an explicit action and read back for confirmation, keyed by the active owner; prior or other accounts are never imported.

## Actual system capability and limits

A separate **Wecker in Android erstellen** button shows the exact chosen time and repeat days for confirmation. The native bridge rechecks foreground, active screen/owner and the Android SET_ALARM permission; it accepts only a bounded hour, minute and unique Calendar weekday integers. It invokes only the official clock action ACTION_SET_ALARM with EXTRA_SKIP_UI=false. A chosen clock application may immediately create an alarm even with its UI shown, so the confirmation explains that and warns about repeats. No clock data or personal label is sent back; dispatch success is not confirmation of ringing or enabled state. **Android-Wecker verwalten** opens the official ACTION_SHOW_ALARMS action separately. Alo never reads, deletes or automatically repeats system alarms.

No network, provider call, database change, background service, exact-alarm permission, real alarm write by tests or new dependencies. The regular APK declares only the Android normal SET_ALARM permission. The offline test APK explicitly blocks it and uses exact-reviewed inert Kotlin/JS stubs; ZIP/DEX checks reject either production clock action. The production package verification requires the module, intent strings and permission.

Sources: [Android common intents — alarm](https://developer.android.com/guide/components/intents-common#Clock), [AlarmClock API](https://developer.android.com/reference/android/provider/AlarmClock).

## Verification and still-open features

Actual Native JSX checks run in 320/390/768 dp and both themes; tests exercise the local draft readback, day/time control, exact Web calendar math, one confirmation, cancellation, stale owner rejection, and the exact synthetic bridge payload. The isolated overlay & APK guard tests exercise permission and action blocking. Full Android/Web CI and genuine Samsung Clock acceptance are required. No independently confirmed OS alarm, actual ringing, custom Alo sound, own AlarmManager scheduling, snooze or restart handling is claimed. Native Web parity remains partial.
