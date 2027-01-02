# Health Connect: revoking a grant invalidates the device preview

Health Connect reads require an explicit metric selection. The Android app
now rechecks only those existing OS permission grants immediately before
displaying a result and, for basic metrics, before the explicit account save.

- Returning from Android settings or another app rechecks the existing
  preview's grants; no automatic health query, network call or permission
  request occurs. An unavailable or revoked grant clears the preview.
- Opening Health Connect settings explicitly also clears the basic preview.
  Saving requires the still-current foreground account/day and selection.
- Kotlin rechecks grants after aggregate callbacks and before returning a
  previous aggregate. No values are returned under a revoked read grant.
- Existing already-saved account rows are not removed or changed. There is
  no Health Connect write permission, export or automatic cloud sync.

Synthetic tests exercise allowed and revoked grants, foreground recheck
without a data read, explicit save blocking, valid scoped save, invalid
permission IDs and stale accounts. Actual Samsung/Health Connect hardware
acceptance remains separate.
