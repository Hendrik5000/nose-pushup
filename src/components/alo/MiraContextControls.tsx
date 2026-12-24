import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  getMiraGrants,
  getAloOwner,
  getAloOwnerEpoch,
  subscribeAloOwner,
  saveMiraGrants,
  type MiraGrants,
} from "@/lib/alo-store";
import { loadRoomsForUser, type LocalRoom } from "@/lib/chat-backend";
export function MiraContextControls({ userId }: { userId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!userId || getAloOwner() !== userId) return <p role="status">Kontodaten werden geprüft.</p>;
  return (
    <MiraContextControlsForAccount
      key={JSON.stringify([userId, epoch])}
      userId={userId}
      epoch={epoch}
    />
  );
}

function MiraContextControlsForAccount({ userId, epoch }: { userId: string; epoch: number }) {
  const [grants, setGrants] = useState(() => getMiraGrants(userId));
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [rooms, setRooms] = useState<LocalRoom[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const searchable = rooms.length > 5;
  const visibleRooms = searchable
    ? rooms.filter((room) => room.name.toLowerCase().includes(query.trim().toLowerCase()))
    : rooms;
  useEffect(() => {
    let active = true;
    const current = () => active && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    const refresh = () => {
      if (current()) setGrants(getMiraGrants(userId));
    };
    refresh();
    window.addEventListener(ALO_EVENT, refresh);
    window.addEventListener(ALO_REMOTE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    void loadRoomsForUser(userId)
      .then((next) => {
        if (current()) {
          setRooms(next);
          setRoomsLoaded(true);
        }
      })
      .catch(() => {
        if (current()) setError("Raumliste nicht verfügbar.");
      });
    return () => {
      active = false;
      window.removeEventListener(ALO_EVENT, refresh);
      window.removeEventListener(ALO_REMOTE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, epoch]);
  const update = (next: MiraGrants, source: string, enabling: boolean) => {
    if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) {
      setError("Konto geändert. Bitte öffne die Freigaben erneut.");
      return;
    }
    const before = JSON.stringify(getMiraGrants(userId));
    if (
      enabling &&
      !window.confirm(
        `${source} für Mira freigeben? Bei einer KI-Anfrage mit App-Kontext können diese Daten an deinen gewählten KI-Anbieter gesendet werden. Freigabe gilt auf diesem Gerät bis zum Widerruf. Bereits gesendete Daten beim Anbieter werden dadurch nicht gelöscht.`,
      )
    )
      return;
    try {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) throw Error("Konto geändert.");
      if (JSON.stringify(getMiraGrants(userId)) !== before) {
        setGrants(getMiraGrants(userId));
        setError("Freigaben wurden inzwischen geändert. Bitte erneut prüfen.");
        return;
      }
      saveMiraGrants(next, userId);
      setError("");
    } catch {
      setError("Freigabe konnte nicht gespeichert werden.");
    }
  };
  return (
    <section className="alo-context space-y-3 text-sm" aria-label="Mira Datenfreigaben">
      <p className="text-xs text-muted-foreground">
        Standardmäßig alles aus. Freigaben gelten nur für dieses Konto und dieses Gerät. Bereits an
        KI-Anbieter gesendete Daten lassen sich hier nicht zurückholen.
      </p>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={grants.training}
          onChange={(e) =>
            update(
              { ...getMiraGrants(userId), training: e.target.checked },
              "Trainingsprofil einschließlich Körperdaten, Trainingswerte und Gesundheitswerte (zusätzlich lokale Auswahl gespeicherter Notiztitel)",
              e.target.checked,
            )
          }
        />
        <span>Training: Profil, Trainingseinheiten und Gesundheitswerte</span>
      </label>
      <details className="rounded-xl bg-secondary/40 p-3 text-xs">
        <summary className="cursor-pointer font-medium">Was darf Mira mit Training?</summary>
        <p className="mt-2">
          Lesen für KI-Kontext: Profil, letzte Trainings, Wochensumme und verfügbare
          Gesundheitswerte, einschließlich gespeicherter Körperdaten.
        </p>
        <p className="mt-1">
          Ändern: Diese Datenfreigabe erteilt kein Recht, Trainings- oder Gesundheitsdaten zu
          bearbeiten. Andere Mira-Aktionen sind davon getrennt.
        </p>
        <p className="mt-1">
          Bei lokalen Notiz-Aktionen kann diese Freigabe zusätzlich gespeicherte Notiztitel zur
          Auswahl anzeigen; eine Aufgabe daraus entsteht erst nach Bestätigung.
        </p>
      </details>
      <p className="text-xs font-semibold">
        Nexus: nur ausdrücklich ausgewählte Räume (bis zu 20 letzte Nachrichten je Raum, insgesamt
        höchstens 40)
      </p>
      <details className="rounded-xl bg-secondary/40 p-3 text-xs">
        <summary className="cursor-pointer font-medium">Was darf Mira mit Nexus?</summary>
        <p className="mt-2">
          Lesen für KI-Kontext: Namen und Beschreibungen ausgewählter zugänglicher Räume sowie
          begrenzte aktuelle Nachrichten.
        </p>
        <p className="mt-1">
          Ändern: Diese Freigabe erlaubt kein Senden, Bearbeiten oder Löschen von Nexus-Nachrichten.
          Direktnachrichten sind nicht enthalten.
        </p>
      </details>
      {searchable && (
        <input
          type="search"
          className="w-full"
          aria-label="Nexus-Räume durchsuchen"
          placeholder="Raum suchen …"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      {searchable && !visibleRooms.length && <p role="status">Kein passender Raum gefunden.</p>}
      {visibleRooms.map((room) => (
        <label className="flex items-center gap-2" key={room.id}>
          <input
            type="checkbox"
            checked={grants.rooms.includes(room.id)}
            onChange={(e) =>
              update(
                {
                  ...getMiraGrants(userId),
                  rooms: e.target.checked
                    ? [...getMiraGrants(userId).rooms.filter((id) => id !== room.id), room.id]
                    : getMiraGrants(userId).rooms.filter((id) => id !== room.id),
                },
                `Nachrichten aus „${room.name}“`,
                e.target.checked,
              )
            }
          />
          <span>{room.name}</span>
        </label>
      ))}
      {!rooms.length && (
        <p className="text-xs text-muted-foreground">
          {roomsLoaded ? "Keine zugänglichen Räume geladen." : "Raumliste noch nicht bestätigt."}{" "}
          Direktnachrichten werden nicht freigegeben.
        </p>
      )}
      <p className="rounded-xl bg-secondary/50 p-3 text-xs" role="status">
        Für KI-Anfragen mit App-Kontext freigegeben:{" "}
        {grants.training ? "Trainingsprofil + Trainings + Gesundheit" : "keine Trainingsdaten"};
        Nexus:{" "}
        {rooms
          .filter((r) => grants.rooms.includes(r.id))
          .map((r) => r.name)
          .join(", ") ||
          (grants.rooms.length
            ? "gespeicherte Freigaben, Raumzugriff nicht bestätigt"
            : "keine Räume")}
        {rooms.some((r) => grants.rooms.includes(r.id)) &&
          grants.rooms.some((id) => !rooms.some((room) => room.id === id)) &&
          "; weitere gespeicherte Freigaben, Raumzugriff nicht bestätigt"}
        . Bei einer solchen Anfrage können auch deine Frage und der aktuelle Mira-Chatverlauf an den
        KI-Anbieter gehen.
      </p>
      {(grants.training || grants.rooms.length > 0) && (
        <button
          className="alo-btn"
          onClick={() => update({ training: false, rooms: [] }, "", false)}
        >
          Alle Freigaben widerrufen
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
