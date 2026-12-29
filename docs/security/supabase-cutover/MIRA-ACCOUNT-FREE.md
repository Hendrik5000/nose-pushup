# Mira account keys and shared free access

This change is opt-in at deployment. It does not configure a credential, spend money, migrate production or switch the live backend.

- Apply account-keyring.sql, account-keyring-session.sql and openrouter-free-budget.sql in order to the independently managed Alo database. The RPCs require a registered account and an active matching session. Personal keys are held in Supabase Vault; only metadata is sent to clients.
- Configure the independent backend and ALO_EXTERNAL_SUPABASE_SERVICE_ROLE_KEY securely on the server. No service credentials in VITE variables, git, logs or chat.
- Set MIRA_ACCOUNT_KEYRING_ENABLED=true after verifying the account identity, isolation, deletion and actual Google login on the target.
- Provision ALO_SHARED_OPENROUTER_KEY on the server from a dedicated OpenRouter account using free access only. Do not buy credits or enable paid automatic routing. Set ALO_SHARED_OPENROUTER_ENABLED=true only after the actual free provider request is verified.
- The built-in option uses only openrouter/free. A pooled atomic budget permits at most 50 attempts per UTC day and 20 per minute; provider limits may be lower. A failed request still consumes an attempt. No automatic paid model or personal-key fallback when exhausted. Personal keys are optional and used only when explicitly selected in shared mode. Image operations require an explicitly configured compatible personal provider.
- Test both ordinary registered and admin accounts, cross-account isolation, sign-out and revoked sessions, daily and minute caps, no-browser-key exposure and failure without retries to paid models. Local synthetic tests are not proof of actual provider availability.
- Leave flags disabled if any prerequisite fails. Preserve the existing backend and deploy only after the independent cutover checks and rollback plan are satisfied.
