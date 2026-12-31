import type { PrivateGameId } from "./private-game-policy";
import {
  INITIAL_RESTORE_GATE_READY,
  INITIAL_RESTORE_GATE_RELEASE,
  RESTORE_TIMEOUT_MS,
} from "./neonhain-autosave";
import {
  isNeonhainQuality,
  isNeonhainSteering,
  type GameMenuPreferences,
  type NeonhainQuality,
  type NeonhainSteering,
} from "./game-menu-preferences";

const MENU_UI = {
  "grid-defense": {
    target: "#pauseDialog .pause-actions",
    surface: "#pauseDialog",
    hints: ".help",
  },
  kupferkern: { target: "#pause-dialog", surface: "#pause-dialog", hints: ".controls .hint" },
  "neon-starfighter": {
    target: "#pause-notice",
    surface: "#pause-notice",
    hints: "#screen-start .help",
    resume: "#pause",
  },
  chess: {
    target: "#pause-dialog .reset-confirm-actions",
    surface: "#pause-dialog",
    hints: "aside .chess-fold:last-of-type",
  },
  "neonhain-city-drive": {
    target: "#overlay .overlay-card > .overlay-actions",
    surface: "#overlay .overlay-card",
    hints: "#keyboard-menu-hint",
  },
} as const satisfies Record<
  PrivateGameId,
  { target: string; surface: string; hints: string; resume?: string }
>;

export type GameMenuEvent = "ready" | "open";

export function readGameMenuEvent(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
  game: PrivateGameId,
): GameMenuEvent | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object" || data.game !== game) return null;
  return data.type === "alo:game-menu:ready:v1"
    ? "ready"
    : data.type === "alo:game-menu:open:v1"
      ? "open"
      : null;
}

export function gameMenuPreferencesMessage(game: PrivateGameId, value: GameMenuPreferences) {
  return {
    type: "alo:game-menu:preferences:v1",
    game,
    showHints: value.showHints === true,
    reduceMenuMotion: value.reduceMenuMotion === true,
    ...(game === "neonhain-city-drive" && isNeonhainQuality(value.neonhainQuality)
      ? { neonhainQuality: value.neonhainQuality }
      : {}),
    ...(game === "neonhain-city-drive" && isNeonhainSteering(value.neonhainSteering)
      ? { neonhainSteering: value.neonhainSteering }
      : {}),
  };
}

export function readNeonhainMenuOption(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
  game: PrivateGameId,
):
  | { key: "neonhainQuality"; value: NeonhainQuality }
  | { key: "neonhainSteering"; value: NeonhainSteering }
  | null {
  if (game !== "neonhain-city-drive" || !frame || event.source !== frame || event.origin !== "null")
    return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || data.type !== "alo:game-menu:option:v1" || data.game !== game) return null;
  if (data.key === "neonhainQuality" && isNeonhainQuality(data.value))
    return { key: data.key, value: data.value };
  if (data.key === "neonhainSteering" && isNeonhainSteering(data.value))
    return { key: data.key, value: data.value };
  return null;
}

export function gameMenuCloseMessage(game: PrivateGameId) {
  return { type: "alo:game-menu:close:v1", game };
}

const MENU_CSS = `
html[data-alo-menu-hints="false"] [data-alo-optional-hint] { display: none !important; }
.alo-shared-pause { box-sizing: border-box; background: #000 !important; color: #f5f5f5 !important; }
dialog.alo-shared-pause { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; border: 0; border-radius: 0; padding: 18px max(14px, env(safe-area-inset-right, 0px)) 18px max(14px, env(safe-area-inset-left, 0px)); overflow: auto; box-shadow: none; }
.alo-shared-pause [data-alo-menu-button] { display: block; min-height: 48px; width: 100%; padding: 10px 16px; border: 1px solid #444; border-radius: 24px; background: #171717; color: #f5f5f5; font: 600 15px/1.3 system-ui, sans-serif; cursor: pointer; pointer-events: auto; margin-block-start: 8px; }
.alo-shared-pause [data-alo-menu-button]:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
#pause-notice.alo-shared-pause:not([hidden]) { position: absolute; inset: 0; transform: none; display: flex; flex-direction: column; justify-content: center; gap: 12px; width: 100%; height: 100%; max-width: none; padding: 18px; border: 0; border-radius: 0; z-index: 20; pointer-events: auto; }
#overlay .overlay-card.alo-shared-pause { width: 100%; max-width: none; border: 0; border-radius: 0; }
/* The initial menu stays visible while its controls are temporarily inert. */
#overlay[data-alo-restore-pending] .overlay-card::before { content: "Spielstand wird geprüft …"; display: block; padding: 12px; color: #f5f5f5; font: 600 15px/1.3 system-ui, sans-serif; text-align: center; }
html[data-alo-menu-motion="reduced"] .alo-shared-pause, html[data-alo-menu-motion="reduced"] .alo-shared-pause * { animation: none !important; transition: none !important; }
@media (prefers-reduced-motion: reduce) { .alo-shared-pause, .alo-shared-pause * { animation: none !important; transition: none !important; } }
`;

/** Only applied to trusted repository-owned static game documents after server auth. */
export function preparePrivateGameMenuDocument(game: PrivateGameId, document: string): string {
  if (!Object.hasOwn(MENU_UI, game)) return document;
  const ui = MENU_UI[game];
  if (
    !ui ||
    document.includes('id="alo-game-menu-bridge"') ||
    !/<\/body>\s*<\/html>\s*$/i.test(document)
  )
    return document;
  const config = JSON.stringify({ game, ...ui });
  const script = `
(function () {
  "use strict";
  const config = ${config};
  const target = document.querySelector(config.target);
  const surface = document.querySelector(config.surface);
  if (!target || !surface || window.parent === window) return;
  surface.classList.add("alo-shared-pause");
  document.querySelectorAll(config.hints).forEach(function (hint) {
    hint.setAttribute("data-alo-optional-hint", "");
  });
  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.textContent = "Einstellungen";
  openButton.setAttribute("data-alo-menu-button", "");
  openButton.addEventListener("click", function () {
    window.parent.postMessage({ type: "alo:game-menu:open:v1", game: config.game }, "*");
  });
  if (config.resume) {
    const resume = document.createElement("button");
    resume.type = "button";
    resume.textContent = "Fortsetzen";
    resume.setAttribute("data-alo-menu-button", "");
    resume.addEventListener("click", function () {
      const button = document.querySelector(config.resume);
      if (button && !surface.hidden) button.click();
    });
    target.appendChild(resume);
  }
  target.appendChild(openButton);
  const cityOptions = config.game === "neonhain-city-drive" ? [
    { key: "neonhainQuality", selector: "#quality-select", values: ["auto", "0.6", "0.85", "1.25"] },
    { key: "neonhainSteering", selector: "#steering-select", values: ["precise", "balanced", "direct"] }
  ] : [];
  cityOptions.forEach(function (option) {
    const select = document.querySelector(option.selector);
    if (!select || select.tagName !== "SELECT") return;
    select.addEventListener("change", function (event) {
      if (!event.isTrusted || !option.values.includes(select.value)) return;
      window.parent.postMessage({ type: "alo:game-menu:option:v1", game: config.game, key: option.key, value: select.value }, "*");
    });
  });
  // The actual engine only restores in its intro phase. Prevent a tap or keyboard
  // start from racing the parent load, including during slow mobile rendering.
  const intro = config.game === "neonhain-city-drive" ? document.querySelector("#overlay") : null;
  let waiting = intro?.dataset?.mode === "intro";
  const blockStart = (event) => {
    if (!waiting || event.key === "Tab") return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const wasInert = Boolean(intro?.inert);
  let gateTimer;
  function releaseGate() {
    if (!waiting) return;
    waiting = false;
    intro.inert = wasInert;
    delete intro.dataset.aloRestorePending;
    window.clearTimeout(gateTimer);
    window.removeEventListener("keydown", blockStart, true);
  }
  if (waiting) {
    intro.inert = true;
    intro.dataset.aloRestorePending = "true";
    window.addEventListener("keydown", blockStart, true);
    // Never strand a player if the parent is older, closed or otherwise unavailable.
    gateTimer = window.setTimeout(releaseGate, ${RESTORE_TIMEOUT_MS + 5_000});
  }
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !event.data) return;
    if (config.game === "neonhain-city-drive" && event.data.type === ${JSON.stringify(INITIAL_RESTORE_GATE_RELEASE)}) {
      releaseGate();
      return;
    }
    if (event.data.game !== config.game) return;
    if (event.data.type === "alo:game-menu:preferences:v1") {
      if (typeof event.data.showHints !== "boolean" || typeof event.data.reduceMenuMotion !== "boolean") return;
      document.documentElement.dataset.aloMenuHints = String(event.data.showHints);
      document.documentElement.dataset.aloMenuMotion = event.data.reduceMenuMotion ? "reduced" : "normal";
      cityOptions.forEach(function (option) {
        const value = event.data[option.key];
        const select = document.querySelector(option.selector);
        if (!select || select.tagName !== "SELECT" || !option.values.includes(value) || select.value === value) return;
        if (!Array.from(select.options).some(function (entry) { return entry.value === value; })) return;
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    } else if (event.data.type === "alo:game-menu:close:v1") {
      openButton.focus({ preventScroll: true });
    }
  });
  window.parent.postMessage({ type: "alo:game-menu:ready:v1", game: config.game }, "*");
  if (waiting) window.parent.postMessage({ type: ${JSON.stringify(INITIAL_RESTORE_GATE_READY)} }, "*");
})();
`;
  return document.replace(
    /<\/body>\s*<\/html>\s*$/i,
    () =>
      `<style id="alo-game-menu-style">${MENU_CSS}</style><script id="alo-game-menu-bridge">${script}</script></body></html>`,
  );
}
