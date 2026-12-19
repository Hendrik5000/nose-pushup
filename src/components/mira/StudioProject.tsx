import { StudioInbox } from "./StudioInbox";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { readProject } from "@/lib/studio-project.functions";

export function StudioProject() {
  const read = useServerFn(readProject);
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [state, setState] = useState("");
  async function refresh() {
    setState("Lädt …");
    setData(undefined);
    try {
      setData(await read());
      setState("");
    } catch {
      setState("Kein Zugriff oder GitHub nicht erreichbar.");
    }
  }
  return (
    <section aria-label="Entwicklerbereich" className="space-y-3 p-4 text-sm">
      <h2 className="font-semibold">Entwicklerbereich · nose-pushup</h2>
      <StudioInbox />
      <p>
        GitHub-Status für Hendrik · Öffentliche Daten auf Anfrage. Keine Liveverbindung zu Codex.
      </p>
      <button
        type="button"
        className="min-h-11 rounded-xl border px-4"
        disabled={state === "Lädt …"}
        onClick={refresh}
      >
        Projektstatus abrufen
      </button>
      <p role="status">{state}</p>
      {data && (
        <>
          <article className="rounded-2xl bg-card p-4 [overflow-wrap:anywhere]">
            <a className="underline" target="_blank" rel="noreferrer" href={data.source}>
              main · {data.sha.slice(0, 10)}
            </a>
            <p>{data.title}</p>
            <time dateTime={data.date}>{new Date(data.date).toLocaleString("de-DE")}</time>
          </article>
          <article className="rounded-2xl bg-card p-4">
            <h3>Mira · lokale Zusammenfassung</h3>
            <p>{data.feed}</p>
            {!!data.updates.length && (
              <p>
                {data.updates.length} Meldungen · {data.updates.filter((x) => x.question).length}{" "}
                Rückfragen · {data.updates.filter((x) => x.preview).length} Vorschauen
              </p>
            )}
            {data.updates.map((item) => (
              <div key={item.number} className="mt-3 border-t py-3 [overflow-wrap:anywhere]">
                <strong>
                  {item.author} · {item.question ? "Rückfrage" : "Meldung"}
                </strong>
                <p>
                  <bdi>{item.title}</bdi>
                </p>
                <a
                  href={item.source}
                  target="_blank"
                  rel="noreferrer"
                  className="block py-2 underline"
                >
                  #{item.number} auf GitHub prüfen
                </a>
                {item.preview && (
                  <a
                    href={item.preview}
                    target="_blank"
                    rel="noreferrer"
                    className="block py-2 underline"
                  >
                    Vorschau · {new URL(item.preview).hostname}
                  </a>
                )}
              </div>
            ))}
            <p>
              GitHub-Issues direkt auf GitHub prüfen. Mira sendet nichts und führt keine Anweisungen
              aus.
            </p>
          </article>
        </>
      )}
    </section>
  );
}
