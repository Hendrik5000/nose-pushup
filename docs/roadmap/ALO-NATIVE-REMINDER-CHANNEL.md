# Android: independent device reminder notification channel

The existing local device reminder already has its own real notification
channel, but Alo only exposes the Live-Timer channel settings. If the device
reminder channel is disabled, the user otherwise has to find it manually.

- Read the actual fixed reminder channel's existence/importance together with
  the existing reminder state. Show new, enabled, disabled, or unknown
  without claiming that notification delivery is guaranteed.
- Open only the existing fixed Alo reminder channel via an explicit user tap.
  The app re-reads current state before the action; Kotlin checks the current
  foreground app, Android API level, and the same fixed package/channel.
  No arbitrary package or channel is accepted from JavaScript.
- The system settings screen remains entirely user-controlled. No new
  notification permission, channel creation on read, automatic permission
  change, account data, provider calls, network or alarm scheduling.
- The isolated emulator build strips the single shared settings intent exactly
  as before. No Android Settings launch is available in that offline build.

Android source reference: [Notification channels](https://developer.android.com/develop/ui/compose/notifications/channels).

Acceptance: current local reminder source UI tests cover new/enabled/disabled
channels, pending blocked delivery, explicit opening, denied/failed opening,
stale state, cancel, and missing permission at 320/390/768 both themes.
Pure parser and action tests and exact offline intent-strip check pass locally.
Full CI and physical Samsung settings screen/notification delivery remain to
be verified. No remote push or Now Bar placement is claimed.
