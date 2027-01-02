# Android system calendar for time capsules

The actual #35 screenshot showed the Web calendar affordance missing on the native custom date field. The Android app now uses the standard local DatePickerDialog with an explicit 44dp calendar control. Manual YYYY-MM-DD entry remains available when the bridge is not supported or the dialog fails.

- One pending promise on the Android UI thread. Strict calendar dates in 2000–2099, earliest tomorrow, current-day change invalidates the response; cancel returns no date. No external activity, permission, storage, network, provider call or clock modification.
- A date is only an unsaved form choice. Explicit Verschließen still validates and saves; opening guards remain unchanged. The local device calendar is not a tamper-proof time lock.
- JS ignores stale account/route/mode callbacks, including A→B→A, and blocks sealing while a date selection is pending. No date or capsule is written by the bridge.
- The x86 offline overlay pins exact bridge bytes and rejects unreviewed changes. ARM64 and x86 artifact verifiers require both actual module markers. Local strict date/cancel/owner tests, actual isolated JSX binding tests, overlay and eight APK parser guards passed. Kotlin compile/full Android and real date dialog still to be verified.
- Official platform guidance: https://developer.android.com/reference/android/app/DatePickerDialog and https://reactnative.dev/docs/legacy/native-modules-android
