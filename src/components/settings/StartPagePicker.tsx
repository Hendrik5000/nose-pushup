import "@/components/gta/hub.css";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { browserGta6Storage } from "@/lib/gta6-progress";
import {
  ALO_START_PAGES,
  getAloStartPage,
  saveAloStartPage,
  type AloStartPage,
} from "@/lib/alo-start-page";

const layout = getRouteApi("/_authenticated");

export function StartPagePicker() {
  const { user } = layout.useRouteContext();
  return <Choice key={user.id} userId={user.id} />;
}

function Choice({ userId }: { userId: string }) {
  const [storage] = useState(() => browserGta6Storage(userId));
  const [page, setPage] = useState(() => getAloStartPage(storage));
  const [status, setStatus] = useState("");

  function choose(next: AloStartPage) {
    if (!saveAloStartPage(storage, next)) {
      setStatus("Nicht gespeichert. Prüfe den lokalen Browserspeicher.");
      return;
    }
    setPage(next);
    setStatus("Für dein Konto auf diesem Gerät gespeichert.");
  }

  return (
    <div className="studio-start">
      <p>Was soll beim Öffnen von Alo erscheinen?</p>
      <div role="group" aria-label="Startseite wählen">
        {ALO_START_PAGES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={page === id} onClick={() => choose(id)}>
            {label}
          </button>
        ))}
      </div>
      <p role="status">
        {status ||
          (storage ? "Gilt für dieses Konto und Gerät." : "Browserspeicher nicht verfügbar.")}
      </p>
      {page === "dashboard" ? (
        <a href="/?view=dashboard">Dashboard öffnen</a>
      ) : (
        <Link to={page === "mira" ? "/ai" : "/gta6"}>
          {page === "mira" ? "Mira öffnen" : "GTA VI Hub öffnen"}
        </Link>
      )}
    </div>
  );
}
