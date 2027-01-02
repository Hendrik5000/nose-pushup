# Native Zeitkapsel

Alo Android now implements the actual Web time-capsule workflow as a local native
tool: a multiline letter, one/six/twelve-month date presets (including leap
years and month-end clamping), a custom date, sealed countdown, opening and
reading, removal and one-step undo while the tool remains active. A visible
letter is never inserted into the capsule list; store list reads return only
metadata. An explicit open checks the current device date before returning
content and records the open date in the same serialized storage operation.
The date is refreshed when the app returns to the foreground or via the refresh
button.

The account-scoped Expo SecureStore uses the existing Android storage mechanism;
it is device-only, bounded to 25 letters, 4,000 characters per letter and
16,000 serialized characters in total. Invalid storage fails closed; no implicit
overwrite or migration. The current tool/account lease is checked around
asynchronous storage accesses. Old callbacks from A→B→A cannot open a letter
in the new session. Removal undo is opaque to the list and expires on tool
close. The native UI explicitly states that a manipulable device clock is not
a secure time lock. No server, provider request, new permission, XP, or
automatic upload. No production data was tested.

Remaining parity: exact Web visuals, date picker, celebration, Alo Island
reminders, Web-to-native data portability and Mira tool operations. Catalog
status remains partial. Tests cover calendar boundaries, invalid dates,
sealed metadata, no early read, separate synthetic owners, deletion/undo,
reload, corrupt storage, stale leases and actual native component interactions
with synthetic storage. Physical Android acceptance is separate.
