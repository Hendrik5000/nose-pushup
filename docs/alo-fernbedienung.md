# Alo-Fernbedienung — Phase 1 (Alo 1.260)

## Was das ehrlich ist — und was nicht

**Umgesetzt (Phase 1):** Alo geräteübergreifend steuern. Vom PC (oder iPad) wird
ein Befehl an ein anderes Gerät gesendet, z. B. „Öffne Training“. Das Zielgerät
führt den Befehl aus, sobald Alo dort im Vordergrund läuft (Abfrage alle 45 s,
zusätzlich bei Fokus/Tab-Wechsel). Parallel kommt eine Push-Benachrichtigung mit
Deep-Link — ein Tipp darauf öffnet den Bereich auch ohne Vordergrund-Ausführung
(der Service-Worker `public/sw.js` öffnet `data.url` bereits).

**Bewusst NICHT umgesetzt (Web-Plattform-Grenze):** Eine OS-Bildschirm-
Fernsteuerung (virtueller steuerbarer Bildschirm des Handys/iPads am PC und
umgekehrt). Browser dürfen keine Eingaben in andere Geräte oder Apps injizieren;
`getDisplayMedia` ist nur lokal nutzbar und auf iOS Safari gar nicht verfügbar.
Dafür wären native Remote-Desktop-Werkzeuge nötig, keine Web-App.

## Voraussetzung: Tabelle `device_commands` (manueller Owner-Schritt)

Die DB-Phase läuft wie bei der admin-gesteuerten Veröffentlichung über Lovable/
Supabase und ist ein manueller Schritt des Owners. Die folgende SQL-Definition
einmal ausführen (Supabase SQL-Editor):

```sql
create table if not exists public.device_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null,
  command text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.device_commands enable row level security;

create policy "device_commands_owner_all"
  on public.device_commands
  for all
  using (auth.uid () = user_id)
  with check (auth.uid () = user_id);

create index if not exists device_commands_user_device_pending
  on public.device_commands (user_id, device_id, status, created_at);
```

Hinweise:

- Die App greift **ausschließlich serverseitig** auf die Tabelle zu
  (`src/lib/remote.functions.ts`, Service-Role-Verbindung). Der Browser nutzt
  die Tabelle nie direkt — die RLS-Policy ist damit eine zusätzliche Absicherung,
  nicht der einzige Schutz.
- `command`: `device-hello` (Gerät meldet sich, `payload.label` = Anzeigename)
  oder `open` (`payload.route` = kuratierter Alo-Bereich).
- `status`: `pending` → `done`, sobald das Zielgerät den Befehl abholt.
- Bis die Tabelle existiert antworten alle Funktionen ehrlich mit
  `available: false`; das Panel im Profil (Einstellungen → Erinnerungen →
  „Alo-Fernbedienung“) zeigt den Hinweis auf diese Datei statt zu scheitern.

## Beteiligte Dateien

| Datei | Rolle |
| --- | --- |
| `src/lib/alo-remote.ts` | Geräte-ID/Name (localStorage), kuratierte Routen-Allowlist, `applyRemoteOpenCommand` |
| `src/lib/remote.functions.ts` | `registerRemoteDevice`, `listRemoteDevices`, `sendRemoteCommand`, `claimRemoteCommands` (Server, auth-pflichtig) |
| `src/components/alo/RemoteControlPanel.tsx` | Panel im Profil (Geräte-Name, Geräteliste, Befehl senden) |
| `src/components/alo/AloWorkspace.tsx` | Empfänger: Gerät meldet sich, holt `pending`-Befehle ab und führt sie aus |
| `public/sw.js` | existierend: Push mit `data.url`-Deep-Link-Öffnung |

## Phase 2 (Ideen, noch nicht freigegeben)

- „Bestätigt“-Rückmeldung ans sendende Gerät (Befehl wurde ausgeführt)
- Weitere Befehlstypen (z. B. Timer starten, Notiz erfassen) — jeweils mit
  echtem Nutzenswert, kein Schein-Feature
- Aufräumen alter `device-hello`-Zeilen (z. B. periodic delete in Supabase)
