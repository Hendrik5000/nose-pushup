# Account preference conflicts

Alo retains the original compare-and-swap revision when a pending setting is edited again. Fetching a newer server revision does not authorize an overwrite. Existing per-feature conflict actions still explicitly rebase only after the user selects the local version.

Under Einstellungen → Konto → Kontoeinstellungen abgleichen, regular accounts can review conflicts for profile appearance, Mira preferences, Marketplace interests, Life RPG and Spaces. The UI compares typed values; does not show API keys, token values, or raw image data. Selecting the account version first saves the typed local choice in a private account-scoped backup. A backup can be restored with an ordinary CAS-protected edit. Preview decisions are pinned to owner epoch, current revision and both values. No migration or existing data reset.

Unit coverage exercises repeated offline edits with a newer server version, explicit CAS rebase, stale choices, cloud restoration and account boundaries with synthetic storage/client. No production settings were changed.
