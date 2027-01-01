# Native Mira: honest model status (staged, 1 January 2027)

Original helper base: a008cbc94be10700b8decd46e67c6931f323245b.
Integrated with the separately revised mascot shell (blob
8d9097f7d3a66b175418a167137a18ec894848b8).

The actual `/native/mira` handler requests and returns only
`google / gemini-3.1-flash-lite` using the active account's existing encrypted
Google key. Native `askMira` preserves its reply-string API and additionally validates the
response's provider/model and optionally reports a scoped receipt. The Web
account's `mira-model` does not select this native route. Do not copy
Web model choices into Native as apparently working controls.

The compact component in Mira settings shows three different facts:

- The fixed Android capability (not a promise that a key or model access works).
- The last actual returned model, **only** when the successful native response
  carries the expected provider and exact model in the still-current owner epoch.
- The separately stored Web model, if the owner explicitly reads it. Read only
  the existing `alo_account_preferences` row, projected as
  `user_id,key,value`, filtered by the exact verified account and `mira-model`.
  Check local non-guest session and verified auth user before reading and check
  the local account/session again after. The existing database RLS is an
  additional boundary; unknown, absent/invalid/foreign or old-account rows
  never become an automatic/default model. No credentials, writes, hidden
  model switches, provider calls, cost changes or new schema are involved.

## Integration

1. Keeps the existing Shell account lease (`spotlightAccount`) and its remount
   on owner/epoch switch. The compact `NativeMiraModelNotice` is in Mira's settings panel. The chat
   header states “Gemini 3.1 Flash-Lite · eigener API-Key” rather than implying
   Web selection. No selector for unsupported models.
2. Uses `createNativeMiraPreferenceGateway(db)` for the existing native Supabase
   client. The offline emulator fixture lacks `auth.getUser`, so the gateway
   is `null`. Merely opening the panel does not read cloud preferences; the
   explicit “Web-Auswahl lesen” button starts the bounded, single-key read.
3. At successful response handling in `expo/mira-request.ts`, both chat and voice
   callers use `confirmNativeMiraResponse(capturedAccount, responseJson)` before
   discarding provider/model metadata. The existing reply-string API has an optional receipt callback; only the
   typed owner/epoch-scoped receipt is held in the UI state. A response claiming
   an unexpected provider/model is rejected rather than silently presented as
   fixed Gemini. Receipts are not persisted in messages or a cloud store.
   Both callers recheck account liveness and abort; the keyed Shell remount
   discards stale account state.
4. The actual endpoint remains unchanged; no paid or alternate provider is
   enabled. A true cross-device model selector will need a separate audited
   server implementation that explicitly supports each route and cost policy.

The combined shell keeps the revised mascot and SecureStore retry logic intact.
The offline emulator source-overlay anchors are preserved.
Synthetic tests verify the exact read projection, guest/owner/epoch gates,
truthful unavailable/display state, actual native response receipt, and
no credential/read/write crossover. No live authenticated reads or inference
are needed for these tests.
