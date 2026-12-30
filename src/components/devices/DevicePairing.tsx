import { Fragment, useEffect, useState } from "react";
import { Check, Copy, Laptop, LoaderCircle, Smartphone } from "lucide-react";
import { LineField } from "@/components/alo/AloLineField";
import { secondsLeft } from "@/lib/device-actions";
import type { MiraDevicePlatform } from "@/lib/mira-device-control";

export type PairingCode = {
  code: string;
  expiresAt: string;
  gatewayUrl: string;
  deviceName: string;
  platform: MiraDevicePlatform;
};

const PLATFORMS = [
  ["android", Smartphone, "Android", "Ton, Akku und Status", "Mein Handy"],
  ["windows", Laptop, "Windows", "Programme, Dateien, Bildschirm und mehr", "Mein PC"],
] as const;

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="device-copy"
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">{copied ? "Kopiert" : label}</span>
    </button>
  );
}

function Code({ pairing, onAgain }: { pairing: PairingCode; onAgain: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = secondsLeft(pairing.expiresAt, now);
  useEffect(() => {
    if (!left) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [left, now]);
  if (!left)
    return (
      <div className="device-code" data-over>
        <p role="status">
          <strong>Der Code ist abgelaufen.</strong>
        </p>
        <button type="button" data-main onClick={onAgain}>
          Neuen Code holen
        </button>
      </div>
    );
  const android = pairing.platform === "android";
  return (
    <div className="device-code">
      <ol>
        <li>
          Öffne auf „{pairing.deviceName}“ die App{" "}
          {android ? "„Mira Geräte-Agent“." : "„Mira Device Agent“ und wähle „Kopplung starten“."}
        </li>
        <li>
          <span>Trage dort diese Adresse ein:</span>
          <code>
            {pairing.gatewayUrl.split(/(?<=[./])/).map((part, index) => (
              <Fragment key={index}>
                {part}
                <wbr />
              </Fragment>
            ))}
          </code>
          <CopyButton text={pairing.gatewayUrl} label="Adresse kopieren" />
        </li>
        <li>
          <span>Und diesen Code{android ? ", dann „Sicher koppeln“" : ""}:</span>
          <output aria-label={`Code ${pairing.code.split("").join(" ")}`}>
            {pairing.code.split("").map((digit, index) => (
              <b key={index} aria-hidden="true">
                {digit}
              </b>
            ))}
          </output>
          <CopyButton text={pairing.code} label="Code kopieren" />
        </li>
      </ol>
      <p className="device-note">
        Noch {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} gültig und nur einmal zu
        gebrauchen.
      </p>
      <p className="device-waiting" role="status">
        <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> Alo wartet auf das
        Gerät{"\u00a0"}…
      </p>
    </div>
  );
}

/** Three steps on one card: what kind of device, its name, then the code for it. */
export function DevicePairing({
  pairing,
  busy,
  onPair,
  onClose,
}: {
  pairing: PairingCode | null;
  busy: boolean;
  onPair: (name: string, platform: MiraDevicePlatform) => void;
  onClose: (() => void) | null;
}) {
  const [platform, setPlatform] = useState<"android" | "windows">("android");
  const [name, setName] = useState("");
  const usual = PLATFORMS.find(([id]) => id === platform)![4];
  return (
    <section className="device-card" aria-labelledby="mira-pair">
      <header>
        <h2 id="mira-pair" tabIndex={-1}>
          Gerät koppeln
        </h2>
        {onClose && (
          <button type="button" onClick={onClose}>
            Schließen
          </button>
        )}
      </header>
      {pairing ? (
        <Code
          key={pairing.code}
          pairing={pairing}
          onAgain={() => onPair(pairing.deviceName, pairing.platform)}
        />
      ) : (
        <form
          className="device-form"
          onSubmit={(event) => {
            event.preventDefault();
            onPair(name.trim() || usual, platform);
          }}
        >
          <div className="device-kinds" role="group" aria-label="Was möchtest du koppeln?">
            {PLATFORMS.map(([id, Icon, title, about]) => (
              <button
                key={id}
                type="button"
                aria-pressed={platform === id}
                onClick={() => setPlatform(id)}
              >
                <Icon aria-hidden="true" />
                <strong>{title}</strong>
                <small>{about}</small>
              </button>
            ))}
          </div>
          <label>
            Wie heißt es bei dir?
            <LineField
              value={name}
              placeholder={usual}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button type="submit" data-main disabled={busy}>
            Code holen
          </button>
        </form>
      )}
    </section>
  );
}
