import { callSocial, loadSocialOverview, type SocialOverview } from "@/lib/social";
import { BUTTON, ConfirmButton, SocialState, useSocial } from "./parts";

const SHARING = [
  ["online", "Online-Status", "Freunde sehen, ob du gerade in eurem Chat bist."],
  ["receipts", "Lesebestätigung", "Freunde sehen, bis wohin du gelesen hast."],
  ["typing", "Schreibanzeige", "Freunde sehen, wenn du gerade schreibst."],
] as const;

/** Everything other people can see of this account, with the way to take it back next to it. */
export function SocialPrivacy() {
  const { data, failed, status, busy, reload, act } = useSocial<SocialOverview>(loadSocialOverview);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const share = (key: (typeof SHARING)[number][0], on: boolean) =>
    act(() => {
      const next = { ...data, [key]: on };
      return callSocial("set_social_settings", {
        p_online: next.online,
        p_receipts: next.receipts,
        p_typing: next.typing,
      });
    }, "Gespeichert.");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Gilt nur gegenseitig: Was du nicht zeigst, siehst du auch bei anderen nicht.
      </p>
      {SHARING.map(([key, label, hint]) => (
        <label key={key} className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 shrink-0"
            checked={data[key]}
            disabled={busy}
            onChange={(event) => void share(key, event.target.checked)}
          />
          <span>
            {label}
            <small className="block text-muted-foreground">{hint}</small>
          </span>
        </label>
      ))}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Geteilte Trainings</h3>
        <p className="text-sm">
          {data.activities ? `${data.activities} im Aktivitätsfeed sichtbar.` : "Keine geteilt."}
        </p>
        {data.activities > 0 && (
          <ConfirmButton
            label="Alle nicht mehr teilen"
            question="Alle geteilten Trainings aus dem Feed nehmen? Deine Trainings selbst bleiben."
            confirm="Ja, nicht mehr teilen"
            disabled={busy}
            onConfirm={() =>
              void act(() => callSocial("unshare_all_activities"), "Nichts mehr geteilt.")
            }
          />
        )}
        {data.lists > 0 && (
          <p className="text-sm">
            {data.lists} {data.lists === 1 ? "Person hat" : "Personen haben"} Zugriff auf deine
            Listen. Ändern kannst du das direkt in der Liste.
          </p>
        )}
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Club-Einladungen</h3>
        <ClubInvitations overview={data} busy={busy} act={act} />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Blockierte Personen</h3>
        {data.blocked.length === 0 && (
          <p className="text-sm">
            Niemand. Im Chat mit einem Freund kannst du über die Chat-Info blockieren.
          </p>
        )}
        <ul className="space-y-2">
          {data.blocked.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">{person.name}</span>
              <button
                type="button"
                className={BUTTON}
                aria-label={`Blockierung von ${person.name} aufheben`}
                disabled={busy}
                onClick={() =>
                  void act(
                    () => callSocial("set_block", { p_user: person.id, p_block: false }),
                    "Aufgehoben. Eine Freundschaft entsteht erst durch eine neue Anfrage.",
                  )
                }
              >
                Aufheben
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}

function ClubInvitations({
  overview,
  busy,
  act,
}: {
  overview: SocialOverview;
  busy: boolean;
  act: (work: () => Promise<unknown>, done?: string) => Promise<boolean>;
}) {
  if (!overview.invitations.length) return <p className="text-sm">Keine offenen Einladungen.</p>;
  const answer = (id: string, accept: boolean, done: string) =>
    act(async () => {
      const worked = await callSocial<boolean>("answer_club_invitation", {
        p_invitation: id,
        p_accept: accept,
      });
      if (!worked) throw new Error("Diese Einladung gilt nicht mehr.");
    }, done);
  return (
    <ul className="space-y-3">
      {overview.invitations.map((one) => (
        <li key={one.id} className="space-y-2 text-sm">
          <p>
            <strong className="break-words">{one.club}</strong>{" "}
            {one.incoming ? `· von ${one.name}` : `· an ${one.name}`} · gültig bis{" "}
            {new Date(one.expiresAt).toLocaleDateString("de-DE")}
          </p>
          <div className="flex flex-wrap gap-2">
            {one.incoming && (
              <button
                type="button"
                className={BUTTON}
                disabled={busy}
                onClick={() => void answer(one.id, true, "Du bist jetzt im Club.")}
              >
                Annehmen
              </button>
            )}
            <button
              type="button"
              className={BUTTON}
              disabled={busy}
              onClick={() =>
                void answer(one.id, false, one.incoming ? "Abgelehnt." : "Zurückgezogen.")
              }
            >
              {one.incoming ? "Ablehnen" : "Zurückziehen"}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** For people without a club: the same invitations where they look for a club. */
export function MyClubInvitations({ onJoined }: { onJoined: () => void }) {
  const { data, failed, status, busy, reload, act } = useSocial<SocialOverview>(loadSocialOverview);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  return (
    <>
      <ClubInvitations
        overview={data}
        busy={busy}
        act={async (work, done) => {
          const worked = await act(work, done);
          if (worked) onJoined();
          return worked;
        }}
      />
      <p role="status">{status}</p>
    </>
  );
}
