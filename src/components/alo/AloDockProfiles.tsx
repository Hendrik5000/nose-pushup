import { useState } from "react";
import { addDockProfile, type DockProfiles, type DockViewport } from "@/lib/alo-dock-profiles";

export function AloDockProfiles({
  profiles,
  viewport,
  pins,
  onProfiles,
  onApply,
}: {
  profiles: DockProfiles;
  viewport: DockViewport;
  pins: string[];
  onProfiles: (next: DockProfiles, label: string) => void;
  onApply: (pins: string[]) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [remove, setRemove] = useState<string | null>(null);
  return (
    <details className="mt-3 space-y-3 rounded-xl border border-border p-3">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
        Dock-Profile &amp; Geräte
      </summary>
      <p className="text-xs text-muted-foreground">
        Profile speichern die Reihenfolge deiner Apps und Ordner. Ordnerinhalte bleiben gemeinsam.
        Alles ist auf diesem Gerät für dein Konto gespeichert.
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={profiles.separate}
          onChange={(e) =>
            onProfiles({ ...profiles, separate: e.target.checked }, "Geräteanordnung geändert.")
          }
        />
        Getrennte Smartphone- und Tablet-/Desktop-Anordnung
      </label>
      {profiles.separate && (
        <p className="text-xs text-muted-foreground">
          Aktiv: {viewport === "phone" ? "kleiner Bildschirm" : "breiter Bildschirm"}. Ein
          Bildschirmgrößenwechsel wechselt deine Anordnung.
        </p>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const next = addDockProfile(profiles, name, pins, "p:" + crypto.randomUUID());
          if (!next) {
            setError("Name doppelt, ungültig oder maximal sechs Profile.");
            return;
          }
          onProfiles(next, "Dock-Profil gespeichert.");
          setName("");
          setError("");
        }}
      >
        <label className="block text-xs">
          Aktuelle Anordnung speichern
          <input
            maxLength={28}
            required
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Schule"
          />
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
        >
          Profil speichern
        </button>
      </form>
      <ul className="divide-y divide-border">
        {profiles.named.map((p) => (
          <li key={p.id} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 break-words text-sm">{p.name}</span>
              <button
                type="button"
                className="min-h-11 shrink-0 text-xs"
                onClick={() => onApply(p.pins)}
              >
                Anwenden
              </button>
            </div>
            {remove === p.id ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  className="min-h-11 text-xs text-destructive"
                  onClick={() => {
                    onProfiles(
                      { ...profiles, named: profiles.named.filter((item) => item.id !== p.id) },
                      "Profil entfernt; Apps bleiben erhalten.",
                    );
                    setRemove(null);
                  }}
                >
                  Entfernen bestätigen
                </button>
                <button type="button" className="min-h-11 text-xs" onClick={() => setRemove(null)}>
                  Abbrechen
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="min-h-11 text-xs text-muted-foreground"
                onClick={() => setRemove(p.id)}
              >
                Profil entfernen
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="status" className="text-xs">
          {error}
        </p>
      )}
    </details>
  );
}
