import { useState } from "react";
import { useDeviceList } from "@/components/alo/useDeviceList";
import {
  buildApp,
  icons,
  colors,
  types,
  validApp,
  type LocalApp,
  type Block,
} from "@/lib/local-block-app";
import { reorder } from "@/lib/alo-milestones";
import { MarketplaceManifestView } from "./lazy-manifest-view";
import { MarketplaceIcon } from "./MarketplaceIcon";
export function BlockEditor({ owner }: { owner: string }) {
  const { items, save, ready, error, reload } = useDeviceList(owner, "alo-block-apps", validApp);
  const [draft, setDraft] = useState<LocalApp | null>(null);
  const [opened, setOpened] = useState("");
  const app = items.find((a) => a.id === opened);
  function change(i: number, update: Partial<Block>) {
    if (draft)
      setDraft({
        ...draft,
        blocks: draft.blocks.map((block, index) => (index === i ? { ...block, ...update } : block)),
      });
  }
  let preview = null;
  let invalid = "";
  try {
    if (draft) preview = buildApp(draft);
  } catch (e) {
    invalid = e instanceof Error ? e.message : "Bitte Eingaben prüfen.";
  }
  return (
    <details className="my-3 rounded-xl border p-3 text-sm [&_button]:min-h-11 [&_button]:rounded-lg [&_button]:bg-muted [&_button]:px-3 [&_button:disabled]:opacity-50 [&_input]:rounded-lg [&_input]:bg-muted [&_input]:p-2">
      <summary className="cursor-pointer py-2 font-semibold">Meine Mini-Apps gestalten</summary>
      <p className="my-2">
        Nur auf diesem Gerät. Timer und Häkchen gelten für die geöffnete Sitzung.
      </p>
      {error && (
        <p role="alert">
          {error}
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              reload();
            }}
          >
            Neu laden
          </button>
        </p>
      )}
      {draft ? (
        <div className="grid min-w-0 gap-3">
          <input
            aria-label="App-Name"
            placeholder="App-Name"
            maxLength={50}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
          <div className="flex flex-wrap gap-2">
            {(Object.keys(icons) as LocalApp["icon"][]).map((icon) => (
              <button
                type="button"
                key={icon}
                aria-label={icons[icon]}
                aria-pressed={draft.icon === icon}
                className="aria-pressed:ring-2"
                onClick={() => setDraft({ ...draft, icon })}
              >
                <MarketplaceIcon icon={icon} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(colors) as LocalApp["color"][]).map((color) => (
              <button
                type="button"
                key={color}
                style={{ background: colors[color], color: "white" }}
                aria-pressed={draft.color === color}
                onClick={() => setDraft({ ...draft, color })}
              >
                {draft.color === color ? "✓ " : ""}
                {color === "mint" ? "Grün" : color === "blue" ? "Blau" : "Pflaume"}
              </button>
            ))}
          </div>
          {draft.blocks.map((block, i) => (
            <fieldset className="grid min-w-0 gap-2 rounded-xl border p-2" key={i}>
              <legend>
                {i + 1} · {types[block.type]}
              </legend>
              <textarea
                className="w-full rounded-lg bg-muted p-2"
                aria-label={"Inhalt " + (i + 1)}
                placeholder={block.type.includes("list") ? "Ein Eintrag pro Zeile" : "Text"}
                value={block.text}
                onChange={(event) => change(i, { text: event.target.value })}
              />
              {block.type === "timer" && (
                <label>
                  Sekunden{" "}
                  <input
                    type="number"
                    min={5}
                    max={7200}
                    value={block.seconds || ""}
                    onChange={(event) => change(i, { seconds: Number(event.target.value) })}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {([-1, 1] as const).map((d) => (
                  <button
                    type="button"
                    key={d}
                    disabled={!draft.blocks[i + d]}
                    onClick={() => setDraft({ ...draft, blocks: reorder(draft.blocks, i, d) })}
                  >
                    {d === 1 ? "Runter" : "Hoch"}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, blocks: draft.blocks.filter((_, index) => index !== i) })
                  }
                >
                  Entfernen
                </button>
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            {(Object.keys(types) as Block["type"][]).map((type) => (
              <button
                type="button"
                disabled={draft.blocks.length >= 12}
                key={type}
                onClick={() =>
                  setDraft({
                    ...draft,
                    blocks: [...draft.blocks, { type, text: types[type], seconds: 60 }],
                  })
                }
              >
                + {types[type]}
              </button>
            ))}
          </div>
          {invalid && <p role="status">{invalid}</p>}
          {preview && (
            <section aria-label="Live-Vorschau">
              <h4
                style={{ background: colors[draft.color], color: "white" }}
                className="flex gap-2 rounded-xl p-3"
              >
                <MarketplaceIcon icon={draft.icon} />
                {draft.name}
              </h4>
              <MarketplaceManifestView key={JSON.stringify(preview)} manifest={preview} preview />
            </section>
          )}
          <button
            type="button"
            disabled={!preview}
            onClick={() => {
              if (save([draft, ...items.filter((a) => a.id !== draft.id)])) {
                setOpened(draft.id);
                setDraft(null);
              }
            }}
          >
            App speichern
          </button>
          <button type="button" onClick={() => setDraft(null)}>
            Abbrechen
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={!ready}
            onClick={() =>
              setDraft({
                name: "Meine App",
                id: crypto.randomUUID(),
                color: "mint",
                icon: "today",
                blocks: [{ type: "timer", text: "Pause", seconds: 60 }],
              })
            }
          >
            Neue Mini-App
          </button>
          {items.map((item) => (
            <div key={item.id} className="my-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="flex items-center gap-2"
                style={{ background: colors[item.color], color: "white" }}
                onClick={() => setOpened(opened === item.id ? "" : item.id)}
                aria-expanded={opened === item.id}
              >
                <MarketplaceIcon icon={item.icon} />
                {item.name}
              </button>
              <button type="button" onClick={() => setDraft(item)}>
                Bearbeiten
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Mini-App löschen?"))
                    save(items.filter((a) => a.id !== item.id));
                }}
              >
                Löschen
              </button>
            </div>
          ))}
          {app && <MarketplaceManifestView key={app.id} manifest={buildApp(app)} />}
        </>
      )}
    </details>
  );
}
