# Native Now Bar: standard training rest

## Finding

The existing Android Live Updates bridge was available in the standalone rest timer
and guided training programs, but not the ordinary exercise workout screen. Ordinary
workouts also deliberately pause when the app is backgrounded; simply inserting the
notification control would remove it on screen lock.

## Fix

- Expose the existing, opt-in native countdown control for a valid standard exercise
  rest (maximum ten minutes), keyed by account, exercise, workout and set.
- Record explicit live intent before the permission dialog leaves the activity. If
  the same opted-in rest is still running when the app is backgrounded, freeze the
  exercise clock (no background repetitions, sensor tracking, or duration inflation)
  but keep the absolute rest deadline. Non-opted-in rests and active sets still
  pause normally. The existing timer controller cancels on expiry, stop, unmount or
  session change; an Android dismissal is not automatically reposted.
- Clarify in notification settings that Samsung Now Bar is not a permanent app
  launcher: the countdown must be running and explicitly posted, and Samsung
  determines actual promotion.

No new permission, provider request, database data or native service is required.
The existing manifest and Android bridge already request the platform's promotion
feature and read its actual promotion flag. Android may show a normal notification
instead; Samsung's real-device behavior is not established by emulator tests.

## Verification

Run `node --experimental-strip-types native-workout-live-check.cjs` from `expo`.
The focused test drives a synthetic ordinary exercise through actual Workout
controls, preserves only the active opted-in rest on background, and confirms that
an active set is still paused. It also exercises the real live-timer component with
mock permission and notification bridges (no auto-post, denial, dismissal, cancel).

Physical Galaxy test: start an ordinary two-set exercise with at least a 60-second
rest; finish the first set; tap **Timer auf Sperrbildschirm anzeigen**; lock while
running. If Alo is offered in **Einstellungen → Sperrbildschirm und AOD → Now Bar →
Live-Benachrichtigungen**, enable it. Inspect the Android notification and Alo's
reported promotion status; only a real appearance on that phone confirms Now Bar.

Platform references:
- [Android live update notifications](https://developer.android.com/develop/ui/views/notifications/live-update)
- [Samsung Now Bar setup](https://www.samsung.com/de/support/mobile-devices/so-verwendest-du-die-now-bar-auf-dem-sperrbildschirm-deines-samsung-galaxy-gerats/)
