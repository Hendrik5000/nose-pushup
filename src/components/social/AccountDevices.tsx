import { callSocial, deviceName, type DeviceSession } from "@/lib/social";
import { ConfirmButton, SocialState, useSocial } from "./parts";

const load = () => callSocial<DeviceSession[]>("my_sessions");
const when = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });

export function AccountDevices() {
  const { data, failed, status, busy, reload, act } = useSocial<DeviceSession[]>(load);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {data.map((one) => (
          <li key={one.id} className="space-y-2 text-sm">
            <p>
              <strong>{deviceName(one.device)}</strong>
              {one.current && " · Dieses Gerät"}
              <span className="block text-muted-foreground">
                Angemeldet {when(one.created_at)}, zuletzt erneuert {when(one.last_used)}
              </span>
            </p>
            {!one.current && (
              <ConfirmButton
                label="Abmelden"
                question={`${deviceName(one.device)} abmelden? Dort muss man sich neu anmelden.`}
                confirm="Ja, abmelden"
                disabled={busy}
                onConfirm={() =>
                  void act(async () => {
                    if (!(await callSocial<boolean>("end_session", { p_session: one.id })))
                      throw new Error("Dieses Gerät war schon abgemeldet.");
                  }, "Abgemeldet. Bis das Gerät es merkt, kann es bis zu einer Stunde dauern.")
                }
              />
            )}
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}
