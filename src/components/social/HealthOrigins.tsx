import { callSocial } from "@/lib/social";
import { HEALTH_VALUES, healthOrigin } from "@/lib/health-origin";
import { SocialState, useSocial } from "./parts";

type Day = { day: string; origins: Record<string, string> };
const load = () => callSocial<Day[]>("my_health_origins");

/** Where each single value of a day came from, also when several sources filled the same day. */
export function HealthOrigins() {
  const { data, failed, reload } = useSocial<Day[]>(load);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const days = data.filter((one) => Object.keys(one.origins).length > 0);
  if (!days.length)
    return <p className="text-sm">Sobald neue Werte ankommen, steht hier ihre Herkunft.</p>;
  return (
    <ul className="space-y-3 text-sm">
      {days.map((one) => (
        <li key={one.day}>
          <strong>{new Date(`${one.day}T12:00:00`).toLocaleDateString("de-DE")}</strong>
          <ul className="text-muted-foreground">
            {HEALTH_VALUES.filter(([key]) => one.origins[key]).map(([key, label]) => (
              <li key={key}>
                {label}: {healthOrigin(one.origins[key])}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
