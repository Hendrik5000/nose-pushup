import { useEffect, useState } from "react";
import {
  ALO_LAUNCHER_SHORTCUT_LIMIT,
  ALO_LAUNCHER_SHORTCUTS,
  DEFAULT_ALO_LAUNCHER_SHORTCUTS,
  launcherShortcutCookie,
  readLauncherShortcutIds,
} from "@/lib/alo-launcher-shortcuts";

export function AndroidLauncherShortcuts() {
  const [picked, setPicked] = useState<string[]>(DEFAULT_ALO_LAUNCHER_SHORTCUTS);
  const [message, setMessage] = useState("");
  useEffect(() => setPicked(readLauncherShortcutIds(document.cookie)), []);

  function toggle(id: string) {
    if (!picked.includes(id) && picked.length >= ALO_LAUNCHER_SHORTCUT_LIMIT) {
      setMessage("Entferne zuerst eine Verknüpfung.");
      return;
    }
    const next = picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id];
    document.cookie = launcherShortcutCookie(next, location.protocol === "https:");
    const actual = readLauncherShortcutIds(document.cookie);
    setPicked(actual);
    setMessage(
      actual.join() === next.join()
        ? "Auswahl auf diesem Gerät gespeichert."
        : "Die Auswahl konnte nicht gespeichert werden.",
    );
  }

  return (
    <details className="mt-4 rounded-2xl bg-card/60 px-3">
      <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold">
        Android-Verknüpfungen
        <span className="ml-auto text-xs font-medium text-muted-foreground">
          {picked.length} / {ALO_LAUNCHER_SHORTCUT_LIMIT}
        </span>
      </summary>
      <p className="mb-2 text-xs text-muted-foreground">
        Wähle bis zu vier Apps für das Menü beim langen Drücken auf das Alo-Symbol. Android kann
        weniger Plätze anzeigen und Änderungen später übernehmen.
      </p>
      <p className="mb-2 text-xs text-muted-foreground">
        {picked.length >= ALO_LAUNCHER_SHORTCUT_LIMIT
          ? "Alle Plätze belegt. Entferne eine App, um eine andere hinzuzufügen."
          : `${ALO_LAUNCHER_SHORTCUT_LIMIT - picked.length} freie Plätze`}
      </p>
      <fieldset className="grid gap-1 sm:grid-cols-2">
        <legend className="sr-only">Apps für Android-Verknüpfungen</legend>
        {ALO_LAUNCHER_SHORTCUTS.map(({ id, name, icons }) => (
          <label
            key={id}
            className="flex min-h-12 items-center gap-3 rounded-xl bg-muted/30 px-2 has-[:disabled]:opacity-60"
          >
            <img src={icons[0].src} alt="" width={32} height={32} className="rounded-lg" />
            <span className="flex-1 text-sm">{name}</span>
            <input
              type="checkbox"
              checked={picked.includes(id)}
              disabled={!picked.includes(id) && picked.length >= ALO_LAUNCHER_SHORTCUT_LIMIT}
              onChange={() => toggle(id)}
              className="h-5 w-5 shrink-0 rounded accent-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            />
          </label>
        ))}
      </fieldset>
      <p className="min-h-8 py-2 text-xs text-muted-foreground" role="status">
        {message}
      </p>
    </details>
  );
}
