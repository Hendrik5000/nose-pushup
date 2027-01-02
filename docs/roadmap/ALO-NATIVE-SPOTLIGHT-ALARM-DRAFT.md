# Spotlight: prepare a real native alarm draft

A precise local phrase such as "Wecker 6:45" now produces one explicit "Weckzeit 06:45 vorbereiten" action. The Web-style example fills the search field only. The bounded parser accepts only valid 24-hour times (optional "um" and "Uhr"), rejects extra instructions, and offers no action unless the real native Wecker route is available. The actual Library modal's existing account/query/one-use lease protects the handoff.

The Wecker screen consumes only a validated time. If an account already has an encrypted device draft, its weekday selection and saved time remain intact; only the unsaved time field is pre-filled. The result explicitly identifies this as a draft. Discard returns to the saved value. Nothing is written and no Android clock action, provider, or confirmation is triggered by Spotlight itself.

Focused actual component and pure parser tests confirm the explicit tap, hidden action if route unavailable, preserved days, no implicit SecureStore/clock write and discard. The full regression suite includes the actual Library's one-use handoff.
