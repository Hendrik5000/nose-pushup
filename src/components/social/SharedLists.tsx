import { useEffect, useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import { callSocial, type SharedList } from "@/lib/social";
import { BUTTON, ConfirmButton, FIELD, FriendPick, SocialState, useSocial } from "./parts";

const load = () => callSocial<SharedList[]>("my_shared_lists");
const REFRESH_MS = 8000;

/** Every entry is changed on its own, so two people at the same time never undo each other. */
export function SharedLists({ userId }: { userId: string }) {
  const { data, failed, status, busy, reload, act } = useSocial<SharedList[]>(load);
  const [title, setTitle] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const shared = !!data?.some((list) => list.people.length > 1);

  useEffect(() => {
    if (!shared) return;
    const refresh = () => document.visibilityState === "visible" && void reload();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [shared, reload]);

  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const item = (list: string, id: string, action: string, text?: string) =>
    act(() =>
      callSocial("shared_list_item", {
        p_list: list,
        p_item: id,
        p_action: action,
        p_text: text ?? null,
      }),
    );
  const share = (list: string, person: string, on: boolean, done: string) =>
    act(() => callSocial("shared_list_share", { p_list: list, p_user: person, p_share: on }), done);
  return (
    <div className="space-y-4">
      {failed && (
        <p role="alert" className="text-sm">
          Keine Verbindung. Du siehst den letzten Stand.
        </p>
      )}
      {data.map((list) => {
        const text = (drafts[list.id] ?? "").trim();
        const setDraft = (value: string) => setDrafts((all) => ({ ...all, [list.id]: value }));
        return (
          <article key={list.id} className="alo-card space-y-3" aria-label={list.title}>
            <h4 className="break-words font-semibold">{list.title}</h4>
            <ul>
              {list.items.map((one) => (
                <li key={one.id} className="flex items-center gap-2">
                  <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0"
                      checked={one.done}
                      disabled={busy}
                      onChange={() => void item(list.id, one.id, one.done ? "open" : "done")}
                    />
                    <span
                      className={`min-w-0 break-words ${one.done ? "text-muted-foreground line-through" : ""}`}
                    >
                      {one.text}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="min-h-11 min-w-11"
                    aria-label={`${one.text} löschen`}
                    disabled={busy}
                    onClick={() => void item(list.id, one.id, "delete")}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!text) return;
                void item(list.id, crypto.randomUUID(), "add", text).then(
                  (saved) => saved && setDraft(""),
                );
              }}
            >
              <LineField
                className={FIELD}
                value={drafts[list.id] ?? ""}
                maxLength={120}
                placeholder="Neuer Eintrag"
                aria-label={`Neuer Eintrag in ${list.title}`}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="submit" className={BUTTON} disabled={busy || !text}>
                Hinzufügen
              </button>
            </form>
            <details>
              <summary className="min-h-11 content-center text-sm">
                {list.people.length > 1 ? `Geteilt mit ${list.people.length - 1}` : "Teilen"}
              </summary>
              <div className="space-y-3">
                <ul>
                  {list.people.map((person) => (
                    <li key={person.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 break-words">{person.own ? "Du" : person.name}</span>
                      {list.owner && !person.own && (
                        <button
                          type="button"
                          className={BUTTON}
                          aria-label={`${person.name} entfernen`}
                          disabled={busy}
                          onClick={() => void share(list.id, person.id, false, "Entfernt.")}
                        >
                          Entfernen
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {list.owner && (
                  <FriendPick
                    userId={userId}
                    label="Freund hinzufügen"
                    action="Teilen"
                    without={list.people.map((person) => person.id)}
                    disabled={busy}
                    onPick={(id) => void share(list.id, id, true, "Geteilt.")}
                  />
                )}
                <ConfirmButton
                  label={list.owner ? "Liste löschen" : "Liste verlassen"}
                  question={
                    list.owner
                      ? "Die Liste für alle löschen? Das lässt sich nicht zurücknehmen."
                      : "Diese Liste verlassen? Der Besitzer kann dich wieder hinzufügen."
                  }
                  confirm={list.owner ? "Ja, löschen" : "Ja, verlassen"}
                  disabled={busy}
                  onConfirm={() =>
                    void share(list.id, userId, false, list.owner ? "Gelöscht." : "Verlassen.")
                  }
                />
              </div>
            </details>
          </article>
        );
      })}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          void act(() => callSocial("shared_list_create", { p_title: title }), "Angelegt.").then(
            (saved) => saved && setTitle(""),
          );
        }}
      >
        <input
          className={FIELD}
          value={title}
          maxLength={60}
          placeholder="Neue Liste, z. B. Einkauf"
          aria-label="Name der neuen Liste"
          onChange={(event) => setTitle(event.target.value)}
        />
        <button type="submit" className={BUTTON} disabled={busy || !title.trim()}>
          Anlegen
        </button>
      </form>
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}
