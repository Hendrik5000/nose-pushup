# Supabase cutover (staged; no live switch)

Current Lovable backend and its OAuth flow stay unchanged by this PR. Target Supabase project: `brbysefwzeokuelybkro` (Frankfurt). Configure only in a separate test build, after verifying the restored database and Google OAuth settings.

- Set `VITE_SUPABASE_URL`, `SUPABASE_URL`, both project IDs and publishable keys consistently for the new project.
- Set `VITE_ALO_AUTH_BACKEND=supabase`; set `VITE_ALO_OAUTH_PROVIDERS=google` only after configuring and testing Google. Apple stays hidden until separately configured.
- Configure the server-only Supabase credential through the deployment's secret settings, never through Git or a browser variable.
- Google needs the new Supabase Auth callback URL and an explicit allowlist of Alo return URLs in Supabase; verify a migrated Google account keeps its original user ID and data. A fresh password login and anonymous behavior must also be tested.
- The backend scope isolates offline queues and personal browser storage: do not copy unknown local data or flush old queued writes into the new database.
- Old database and deployment remain unchanged until final data delta, security and end-to-end checks pass. No automatic migration or seed activation.
