-- Alo 1.208: Mira-Gedaechtnis-Sync. Optionaler Cloud-Speicher fuer Miras
-- Opt-in-Langzeitgedaechtnis. Pro Konto isoliert, RLS erzwingt Eigentumsrechte.
-- Hinweis: Automatisches Migration-Deployment bleibt laut supabase/config.toml
-- pausiert; diese Datei wird manuell im SQL-Editor angewendet.

create table if not exists public.mira_memory_notes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 280),
  source text not null default 'manual' check (source in ('manual', 'suggested')),
  created_at timestamptz not null default now()
);

alter table public.mira_memory_notes enable row level security;

revoke all on public.mira_memory_notes from PUBLIC, anon, authenticated, service_role;
grant select, insert, delete on public.mira_memory_notes to authenticated;

drop policy if exists "mira_memory_notes_select_own" on public.mira_memory_notes;
create policy "mira_memory_notes_select_own" on public.mira_memory_notes
  for select using (auth.uid() = user_id);

drop policy if exists "mira_memory_notes_insert_own" on public.mira_memory_notes;
create policy "mira_memory_notes_insert_own" on public.mira_memory_notes
  for insert with check (auth.uid() = user_id);

drop policy if exists "mira_memory_notes_delete_own" on public.mira_memory_notes;
create policy "mira_memory_notes_delete_own" on public.mira_memory_notes
  for delete using (auth.uid() = user_id);

create index if not exists mira_memory_notes_user_created_idx
  on public.mira_memory_notes (user_id, created_at desc);
