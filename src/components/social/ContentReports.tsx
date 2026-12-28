import { callSocial, REPORT_REASONS, type ContentReport } from "@/lib/social";
import { BUTTON, SocialState, useSocial } from "./parts";

const load = () => callSocial<ContentReport[]>("list_content_reports");
const KIND = { message: "Chat-Nachricht", club_post: "Club-Beitrag", app: "App" };
const STATUS = { open: "Offen", done: "Erledigt", dismissed: "Unbegründet" };

/** For Alo's admins; the database checks the role again with every request. */
export function ContentReports() {
  const { data, failed, status, busy, reload, act } = useSocial<ContentReport[]>(load);
  return (
    <section className="space-y-3" aria-labelledby="content-reports-title">
      <h2 id="content-reports-title" className="text-lg font-semibold">
        Gemeldete Inhalte
      </h2>
      {!data?.length ? (
        <SocialState
          failed={failed}
          empty={data ? "Keine Meldungen." : undefined}
          onRetry={() => void reload()}
        />
      ) : (
        <ul className="space-y-3">
          {data.map((one) => (
            <li key={one.id} className="space-y-2 rounded-2xl border border-border p-3 text-sm">
              <p>
                <strong>{KIND[one.kind]}</strong> ·{" "}
                {REPORT_REASONS.find(([value]) => value === one.reason)?.[1] ?? one.reason} ·{" "}
                {STATUS[one.status]} · {new Date(one.created_at).toLocaleString("de-DE")}
              </p>
              {one.excerpt && <blockquote className="break-words">„{one.excerpt}“</blockquote>}
              {one.note && <p className="break-words">Hinweis: {one.note}</p>}
              {one.status === "open" && (
                <div className="flex flex-wrap gap-2">
                  {(["done", "dismissed"] as const).map((next) => (
                    <button
                      key={next}
                      type="button"
                      className={BUTTON}
                      disabled={busy}
                      onClick={() =>
                        void act(
                          () =>
                            callSocial("close_content_report", {
                              p_report: one.id,
                              p_status: next,
                            }),
                          "Gespeichert.",
                        )
                      }
                    >
                      {STATUS[next]}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-sm">
        {status}
      </p>
    </section>
  );
}
