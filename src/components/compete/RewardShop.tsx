import { useState, useSyncExternalStore } from "react";
import { Check, Coins, Gift, Snowflake } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { celebrate } from "@/lib/alo-alive";
import { rewardAccent, rewardFrame, rewardName, wearFrame, wornFrame } from "@/lib/rewards";
import { applyCustomAccent, getStoredCustomAccent } from "@/lib/theme";
import "@/alo-frames.css";
import "./reward-shop.css";

export type ShopItem = {
  id: string;
  name: string;
  description: string;
  kind: string;
  icon: string;
  cost: number;
};

const german = (value: number) => value.toLocaleString("de-DE");
const watchAccent = (changed: () => void) => {
  window.addEventListener("np-theme-change", changed);
  return () => window.removeEventListener("np-theme-change", changed);
};

/** What the thing looks like, before anyone pays for it. */
function Preview({ item }: { item: ShopItem }) {
  const frame = rewardFrame(item.id);
  const accent = rewardAccent(item.id);
  return (
    <span className="reward-preview" aria-hidden="true">
      {frame ? (
        <span data-frame-look={frame} />
      ) : accent ? (
        <span data-colour style={{ background: accent }} />
      ) : item.kind === "streak_freeze" ? (
        <Snowflake />
      ) : (
        <Gift />
      )}
    </span>
  );
}

/** Everything coins are good for: what it looks like, how far it is, and what is worn right now. */
export function RewardShop({
  owner,
  items,
  coins,
  owned,
  onBuy,
}: {
  owner: string;
  items: readonly ShopItem[];
  coins: number;
  owned: readonly string[];
  /** Resolves to what went wrong, or to null. */
  onBuy: (item: ShopItem) => Promise<string | null>;
}) {
  const [affordable, setAffordable] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [frame, setFrame] = useState(() => wornFrame(owner));
  const accent = useSyncExternalStore(watchAccent, getStoredCustomAccent, () => null);

  const has = (item: ShopItem) => item.kind !== "streak_freeze" && owned.includes(item.id);
  const shown = items.filter((item) => !affordable || (!has(item) && item.cost <= coins));

  const buy = async (item: ShopItem, button: Element) => {
    setBusy(true);
    setSaid("");
    const problem = await onBuy(item);
    setBusy(false);
    setAsking(null);
    setSaid(problem ?? `${rewardName(item)} freigeschaltet`);
    if (!problem) celebrate(button);
  };

  return (
    <section id="social-rewards" className="reward-shop" aria-labelledby="reward-shop-title">
      <header>
        <h2 id="reward-shop-title">Belohnungs-Shop</h2>
        <p>
          <Coins aria-hidden="true" />
          <strong>
            <CountUp value={coins} />
          </strong>{" "}
          Münzen
        </p>
        <button type="button" aria-pressed={affordable} onClick={() => setAffordable(!affordable)}>
          Nur bezahlbare
        </button>
      </header>
      <p role="status">{said}</p>
      {shown.length === 0 && (
        <p>
          {affordable
            ? "Aktuell gibt es für dein Guthaben keine weiteren Belohnungen."
            : "Gerade gibt es keine Belohnungen."}
        </p>
      )}
      <ul>
        {shown.map((item) => {
          const name = rewardName(item);
          const look = rewardFrame(item.id);
          const colour = rewardAccent(item.id);
          const worn = look ? frame === look : colour !== null && accent === colour;
          const missing = item.cost - coins;
          return (
            <li key={item.id} data-kind={item.id}>
              <Preview item={item} />
              <h3>{name}</h3>
              <p>{item.description}</p>
              {has(item) ? (
                look || colour ? (
                  <button
                    type="button"
                    aria-pressed={worn}
                    aria-label={`${name} ${worn ? "ablegen" : "anlegen"}`}
                    onClick={() => {
                      if (colour) applyCustomAccent(worn ? null : colour);
                      else if (wearFrame(owner, worn ? null : look)) setFrame(worn ? null : look);
                      else setSaid("Dieses Gerät kann sich deine Auswahl nicht merken.");
                    }}
                  >
                    {worn && <Check aria-hidden="true" />}
                    {worn ? "Angelegt" : "Anlegen"}
                  </button>
                ) : (
                  <span className="reward-owned">
                    <Check aria-hidden="true" /> Gehört dir
                  </span>
                )
              ) : missing > 0 ? (
                <div className="reward-way">
                  <progress
                    aria-label={`Münzen für ${name}`}
                    value={Math.max(0, coins)}
                    max={item.cost}
                  />
                  <small>
                    Noch {german(missing)} von {german(item.cost)}
                  </small>
                </div>
              ) : asking === item.id ? (
                <div className="reward-ask" role="group" aria-label={`${name} freischalten?`}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(event) => void buy(item, event.currentTarget)}
                  >
                    {busy ? "Einen Moment …" : `${german(item.cost)} ausgeben`}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setAsking(null)}>
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="reward-price"
                  disabled={busy}
                  aria-label={`${name} für ${german(item.cost)} Münzen holen`}
                  onClick={() => {
                    setSaid("");
                    setAsking(item.id);
                  }}
                >
                  <Coins aria-hidden="true" />
                  {german(item.cost)}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p>
        Münzen gibt es nur für bestätigte Saisonleistungen. Rahmen und Farben siehst du auf diesem
        Gerät, andere sehen sie nicht.
      </p>
    </section>
  );
}
