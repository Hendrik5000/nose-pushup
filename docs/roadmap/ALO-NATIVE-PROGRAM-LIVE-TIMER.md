# Program rest timer on Android

The existing native Live Update controller is now usable from a training
program's active set-rest interval. The control mounts only for the explicit
local rest timer, with a positive remaining duration and the existing 10-minute
native bridge limit. The user must separately tap to show it. It is removed
when the rest finishes or is cancelled, or on day/account unmount. The native
controller cancels its own posted notification. No new permission, provider,
server, health record, XP or background process is introduced.

The native program component test exercises actual state transitions with an
isolated mock of the live-notification child; the existing bridge/controller
tests cover its lifecycle. This is not a Samsung Now Bar device result.
Samsung/One UI ultimately decides whether the notification is promoted.
