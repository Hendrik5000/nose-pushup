# Native Android: one-shot device reminder (NATIVE-SYS-07 partial)

The Android notification settings now offer a neutral, device-local reminder after 15, 30 or 60
minutes. Selecting a time does not create an alarm. Only the explicit plan action may schedule it.
The app refuses a second reminder until the existing one is cancelled or consumed. Its state can
be refreshed and the pending reminder can be cancelled even if Android notification delivery
has been disabled in the meantime.

Android uses an inexact monotonic elapsed-realtime alarm, not an exact-alarm permission.
The receiver is explicit, non-exported, has no intent filter and checks a private random token
and deadline, then consumes the token before posting. The separate notification channel is created
only after an explicit request; permission and channel state are rechecked before delivery. The
content is neutral ("Deine Geräte-Erinnerung ist fällig"), private on the lock screen, with no
account identity, task, health, conversation or other private text. This is intentionally a
device-level reminder, **not account synchronization, Nexus push, or a recurring alarm**.
The app discloses Android timing delays, possible loss after reboot/force-stop, and the last
status observation; it does not claim delivery. No new permissions, services, provider, or cost.

The offline app cannot register the receiver or schedule an alarm: the disposable overlay
removes its exact alarm call and receiver, fails on unreviewed alternate scheduling methods,
and the actual APK guard rejects the receiver and existing blocked permissions.
The isolated build cannot access actual notification state. New native bridge markers must be
present in both compiled package types. Real Galaxy device and background-delivery acceptance
remain open; never send a test reminder during CI.

Reference: https://developer.android.com/develop/background-work/services/alarms
