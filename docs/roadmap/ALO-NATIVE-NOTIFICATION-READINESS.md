# Android notifications: actual device readiness

Native Profile → Einstellungen → Benachrichtigungen now reads the existing Android notification
permission, app-level switch, and actual Alo Live-Timer channel. Opening the page does not create
channels, request permissions, post notifications or change settings. The existing timer creates its
channel on explicit use. The UI distinguishes an uncreated channel from a disabled channel and never
claims that Android push or Samsung Now Bar delivery has occurred.

A user can explicitly request the Android permission or open OS settings for the exact Alo package
and existing timer channel. Actions re-read current readiness, are serialized and discard stale
results. Returning to the foreground refreshes the status. The isolated emulator build cannot open
system settings or request notification permissions via this bridge. No new permission, transport,
push token, cloud write, alarm, background service or cost is introduced.

Sources: [Android notification channels](https://developer.android.com/develop/ui/compose/notifications/channels),
[Android Settings](https://developer.android.com/reference/android/provider/Settings).
Verification: actual JSX branches and synthetic OS bridge exercise permission denial, app and channel
settings, foreground refresh, stale status and unsupported devices; ARM64/x86 packages must contain
both new native method markers. Physical device verification, push notifications, reminders, and
Samsung Now Bar promotion remain separate.
