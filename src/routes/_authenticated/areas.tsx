import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ALARM_SETTINGS_EVENT, readSavedAlarmSettings, type AlarmSettings } from "@/lib/alarm";
import { HomeAppMenuLayout } from "@/components/HomeAppMenuLayout";
import { HOME_OTHER_AREAS } from "@/lib/home-app-menus";

export const Route = createFileRoute("/_authenticated/areas")({
  head: () => ({
    meta: [
      { title: "Weitere Bereiche — Alo" },
      { name: "description", content: "Alle weiteren Trainings-, Gesundheits- und Alo-Bereiche." },
    ],
  }),
  component: MoreAreasPage,
});

function areaGroup(path: string) {
  switch (path) {
    case "/health":
    case "/alarm":
      return "Gesundheit & Alltag";
    case "/programs":
    case "/calisthenics":
    case "/run":
      return "Training";
    default:
      return "Wettkampf & Teams";
  }
}

const groups = new Set(HOME_OTHER_AREAS.map(({ to }) => areaGroup(to)));
const areasByGroup = Array.from(groups, (group) => ({
  group,
  areas: HOME_OTHER_AREAS.filter(({ to }) => areaGroup(to) === group),
}));

function MoreAreasPage() {
  const { user } = Route.useRouteContext();
  const [savedAlarm, setSavedAlarm] = useState<AlarmSettings | null>(null);
  useEffect(() => {
    const loadAlarm = () => setSavedAlarm(readSavedAlarmSettings(user.id));
    loadAlarm();
    window.addEventListener(ALARM_SETTINGS_EVENT, loadAlarm);
    window.addEventListener("storage", loadAlarm);
    return () => {
      window.removeEventListener(ALARM_SETTINGS_EVENT, loadAlarm);
      window.removeEventListener("storage", loadAlarm);
    };
  }, [user.id]);

  return (
    <HomeAppMenuLayout
      eyebrow="ALO · APPS"
      title="Weitere Bereiche"
      description="Plane dein Training, finde ein Team oder sieh dir deine Platzierung an."
    >
      <nav className="studio-areas space-y-8" aria-label="Alle weiteren Alo-Bereiche">
        {areasByGroup.map(({ group, areas }) => (
          <section key={group}>
            <h2 className="mb-3 text-xl font-bold tracking-tight">{group}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {areas.map(({ to, label, icon: Icon, description }) => (
                <Link
                  key={to}
                  to={to}
                  aria-label={`${label} öffnen`}
                  className="group flex min-h-32 flex-col justify-between rounded-2xl border border-border/70 bg-card/75 p-4 shadow-sm transition hover:border-primary/45 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-36 sm:p-5"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary/15">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="mt-4 block">
                    <span className="block text-sm font-bold leading-tight">{label}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                      {to === "/alarm" && savedAlarm
                        ? `${description} · Täglich ${savedAlarm.time} · ${savedAlarm.enabled ? "Ein" : "Aus"}`
                        : description}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </nav>
    </HomeAppMenuLayout>
  );
}
