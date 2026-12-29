# Supabase cutover (staged; no live switch)

Current Lovable backend and its OAuth flow stay unchanged by this PR. Target Supabase project: `brbysefwzeokuelybkro` (Frankfurt). Configure only in a separate test build, after verifying the restored database and Google OAuth settings.

- Set `VITE_SUPABASE_URL`, `SUPABASE_URL`, both project IDs and publishable keys consistently for the new project.
- Set `VITE_ALO_AUTH_BACKEND=supabase`; set `VITE_ALO_OAUTH_PROVIDERS=google` only after configuring and testing Google. Apple stays hidden until separately configured.
- Configure a **separate** server-only secret named `ALO_EXTERNAL_SUPABASE_SERVICE_ROLE_KEY` through the deployment's secret settings for the independent project. Do not copy the old managed Lovable key, put it in Git, or use a `VITE_` browser variable. The legacy deployment continues to use its existing `SUPABASE_SERVICE_ROLE_KEY`; the external path fails closed if the dedicated key is absent or identical to the legacy key. Verify both the backend/project URL and actual server request in the isolated build.
- Google needs the new Supabase Auth callback URL and an explicit allowlist of Alo return URLs in Supabase; verify a migrated Google account keeps its original user ID and data. A fresh password login and anonymous behavior must also be tested.
- The backend scope isolates offline queues and personal browser storage: do not copy unknown local data or flush old queued writes into the new database.
- Old database and deployment remain unchanged until final data delta, security and end-to-end checks pass. No automatic migration or seed activation.
