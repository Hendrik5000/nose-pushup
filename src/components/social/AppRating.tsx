import { useCallback } from "react";
import { callSocial } from "@/lib/social";
import { ReportContent } from "./ReportContent";
import { BUTTON, SocialState, useSocial } from "./parts";

type Rating = { average: number | null; votes: number; mine: number | null };

export function AppRating({ appId, own }: { appId: string; own: boolean }) {
  const load = useCallback(
    async () => (await callSocial<Rating[]>("app_rating", { p_app: appId }))[0],
    [appId],
  );
  const { data, failed, status, busy, reload, act } = useSocial<Rating>(load);
  return (
    <section
      className="mt-4 space-y-3 rounded-2xl border border-border/70 bg-card/60 p-4"
      aria-label="Bewertung"
    >
      <h3 className="text-sm font-bold">Bewertung</h3>
      {!data ? (
        <SocialState failed={failed} onRetry={() => void reload()} />
      ) : (
        <>
          <p className="text-sm">
            {data.votes
              ? `${Number(data.average).toLocaleString("de-DE")} von 5 Sternen aus ${data.votes} ${data.votes === 1 ? "Bewertung" : "Bewertungen"}`
              : "Noch keine Bewertung."}
          </p>
          {!own && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Deine Bewertung">
              {[1, 2, 3, 4, 5].map((stars) => (
                <button
                  key={stars}
                  type="button"
                  className={`${BUTTON} ${data.mine === stars ? "bg-secondary font-bold" : ""}`}
                  aria-pressed={data.mine === stars}
                  aria-label={`${stars} ${stars === 1 ? "Stern" : "Sterne"}`}
                  disabled={busy}
                  onClick={() =>
                    void act(
                      () =>
                        callSocial("app_rating", {
                          p_app: appId,
                          p_stars: data.mine === stars ? 0 : stars,
                        }),
                      data.mine === stars ? "Bewertung entfernt." : "Bewertung gespeichert.",
                    )
                  }
                >
                  {stars} ★
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <p role="status" className="text-sm">
        {status}
      </p>
      {!own && <ReportContent kind="app" target={appId} />}
    </section>
  );
}
