import "@/components/gta/hub.css";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { browserGta6Storage, GTA6_DEFAULT_HOME_STORAGE_KEY as key } from "@/lib/gta6-progress";

const layout = getRouteApi("/_authenticated");

export function StartPagePicker() {
  const { user } = layout.useRouteContext();
  return <Choice key={user.id} userId={user.id} />;
}

function Choice({ userId }: { userId: string }) {
  const [storage] = useState(() => browserGta6Storage(userId));
  const [dashboard, setDashboard] = useState(() => storage?.getItem(key) === "off");
  const [status, setStatus] = useState("");
  function choose(next: boolean) {
    try {
      const value = next ? "off" : "on";
      storage?.setItem(key, value);
      if (storage?.getItem(key) !== value) throw new Error();
      setDashboard(next);
      setStatus("Für dein Konto auf diesem Gerät gespeichert.");
    } catch {
      setStatus("Nicht gespeichert. Prüfe den lokalen Browserspeicher.");
    }
  }
  return (
    <div className="studio-start">
      <p>Was soll beim Öffnen von Alo erscheinen?</p>
      <div role="group" aria-label="Startseite wählen">
        <button type="button" aria-pressed={!dashboard} onClick={() => choose(false)}>
          GTA VI Hub
        </button>
        <button type="button" aria-pressed={dashboard} onClick={() => choose(true)}>
          Dashboard
        </button>
      </div>
      <p role="status">
        {status ||
          (storage ? "Gilt für dieses Konto und Gerät." : "Browserspeicher nicht verfügbar.")}
      </p>
      <Link to={dashboard ? "/" : "/gta6"}>{dashboard ? "Dashboard" : "Hub"} öffnen →</Link>
    </div>
  );
}
