/**
 * Mira Computer-Use: Mira bekommt einen sichtbaren virtuellen Mauszeiger und kann
 * damit die Alo-Website bedienen (Apps öffnen, klicken, tippen, scrollen, suchen).
 * Ablauf: Anweisung → deterministischer Plan → Ausführung mit echten DOM-Ereignissen;
 * der Cursor wird über das globale "mira-pointer"-Event gesteuert und überall sichtbar.
 * Ehrliche Grenze: Fremde Websites im Alo-Browser laufen in einem sandboxed iframe ohne
 * allow-same-origin — dort bedient Mira die Browser-Oberfläche (Adressleiste, Tabs,
 * Modi) und bewegt den Zeiger sichtbar, kann aber nicht in die Seite selbst klicken.
 */

import { ALO_APP_REGISTRY } from "@/lib/app-registry";
import { findSensitiveActionLabel } from "@/lib/alo-permissions";
import { scrollMotion } from "./alo-motion";

export type MiraPointerStep =
  | { kind: "open"; label: string; route: string; hash?: string }
  | { kind: "click"; label: string; target: string }
  | { kind: "type"; label: string; target: string; text: string }
  | { kind: "scroll"; label: string; direction: "up" | "down" }
  | { kind: "search"; label: string; query: string }
  | { kind: "unresolved"; label: string; reason: "ambiguous_personal_app" | "ambiguous_route" };

export type MiraPointerPersonalApp = Readonly<{ appId: string; name: string }>;

export const MIRA_POINTER_EVENT = "mira-pointer";

export interface MiraPointerState {
  x: number;
  y: number;
  label: string;
  active: boolean;
}

export function emitMiraPointer(state: MiraPointerState) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(MIRA_POINTER_EVENT, { detail: state }));
}

export function describePointerStep(step: MiraPointerStep): string {
  switch (step.kind) {
    case "open":
      return `Öffne ${step.label}`;
    case "click":
      return `Klicke auf „${step.label}“`;
    case "type":
      return `Tippe „${step.text}“ in ${step.label}`;
    case "scroll":
      return step.label;
    case "search":
      return `Suche nach „${step.query}“`;
    case "unresolved":
      return step.reason === "ambiguous_route"
        ? `„${step.label}“ bezeichnet mehrere Alo-Bereiche; wähle ein eindeutiges Ziel`
        : `„${step.label}“ ist mehrfach installiert; wähle die App im Marketplace aus`;
  }
}

type MinimalRouter = { navigate: (opts: { to: string; hash?: string }) => unknown };
const registered: { router: MinimalRouter | null } = { router: null };

export function setActiveMiraRouter(router: MinimalRouter | null) {
  registered.router = router;
}

export function navigateMiraRoute(route: string, hash?: string) {
  if (registered.router) {
    try {
      registered.router.navigate(hash ? { to: route, hash } : { to: route });
      return;
    } catch {
      /* Fallback unten */
    }
  }
  if (typeof window !== "undefined") window.location.assign(hash ? `${route}#${hash}` : route);
}

export const MIRA_POINTER_ROUTES: Array<{ keys: string[]; route: string; label: string }> =
  ALO_APP_REGISTRY.map((app) => ({
    keys: [app.title.toLowerCase(), ...app.aliases],
    route: app.route,
    label: app.title,
  }));

const SPLIT_PATTERN =
  /(?:,\s*)?\bund\s+(?=(?:klicke|tippe|schreibe|gib|scrolle|öffne|oeffne|geh|gehe|suche|bewege)\b)|\s*\bdann\s+(?=(?:klicke|tippe|schreibe|gib|scrolle|öffne|oeffne|geh|gehe|suche|bewege)\b)|;\s*/i;

export function planMiraPointerSteps(
  instruction: string,
  personalApps: readonly MiraPointerPersonalApp[] = [],
): MiraPointerStep[] {
  const clean = instruction.trim();
  if (!clean) return [];
  const fragments = clean
    .split(SPLIT_PATTERN)
    .map((part) => part.trim())
    .filter(Boolean);

  const steps: MiraPointerStep[] = [];
  for (const fragment of fragments) {
    const step = planSinglePointerStep(fragment, personalApps);
    if (step) steps.push(step);
  }
  return steps;
}

function planSinglePointerStep(
  fragment: string,
  personalApps: readonly MiraPointerPersonalApp[],
): MiraPointerStep | null {
  const text = fragment.trim().replace(/^[,.!?]+|[,.!?]+$/g, "");
  if (!text) return null;

  const openInstruction = stripEnglishPoliteOpenRequest(text);
  const germanQuestionOpenMatch = text.match(
    /^(?:(?:kannst|könntest|koenntest|würdest|wuerdest)\s+du)(?:\s+bitte)?\s+(.+?)\s+(?:öffnen|oeffnen|starten|aufrufen)$/i,
  );
  if (germanQuestionOpenMatch?.[1]) {
    const rest = germanQuestionOpenMatch[1].trim();
    if (negatedNavigation(rest)) return null;
    const openStep = resolvePointerOpenTarget(rest, personalApps);
    return openStep ? openStep : { kind: "click", label: rest, target: rest };
  }

  const exactOpenMatch = openInstruction.match(
    /^(?:(?:bitte|please)\s+)?(?:öffne|oeffne|starte|open|launch|wechsle\s+zu|geh\s+(?:zu|zur|zum|auf)|gehe\s+(?:zu|zur|zum|auf)|mach\s+auf)\s+(?:(?:bitte|please)\s+)?(.+)$/i,
  );
  if (exactOpenMatch) {
    if (negatedNavigation(exactOpenMatch[1])) return null;
    const exactPersonalApp = resolvePointerOpenTarget(exactOpenMatch[1].trim(), personalApps, true);
    if (exactPersonalApp) return exactPersonalApp;
  }

  const openMatch = openInstruction.match(
    /^(?:(?:bitte|please)\s+)?(?:öffne|oeffne|starte|open|launch|wechsle\s+zu|geh\s+(?:zu|zur|zum|auf)|gehe\s+(?:zu|zur|zum|auf)|mach\s+auf)\s+(?:(?:bitte|please)\s+)?(?:die\s+|den\s+|das\s+|der\s+|the\s+)?(.+)$/i,
  );
  if (openMatch) {
    const rest = openMatch[1].trim();
    if (negatedNavigation(rest)) return null;
    const openStep = resolvePointerOpenTarget(rest, personalApps);
    return openStep ? openStep : { kind: "click", label: rest, target: rest };
  }

  const clickMatch = text.match(
    /^(?:klicke?|drücke|tippe\s+auf)\s+(?:auf\s+|auf\s+das\s+|auf\s+die\s+|auf\s+den\s+)?(.+)$/i,
  );
  if (clickMatch) {
    const rest = clickMatch[1].trim();
    if (negatedNavigation(rest)) return null;
    const openStep = resolvePointerOpenTarget(rest, personalApps);
    return openStep ? openStep : { kind: "click", label: rest, target: rest };
  }

  const typeMatch = text.match(
    /^(?:tippe|schreibe|gib)\s+(.+?)\s+in\s+(?:das\s+|die\s+|dem\s+|den\s+)?(.+?)\s*(?:ein)?[.!?]*$/i,
  );
  if (typeMatch?.[1] && typeMatch[2]) {
    return {
      kind: "type",
      label: typeMatch[2].trim(),
      target: typeMatch[2].trim(),
      text: typeMatch[1].trim().replace(/^["'„“]|["'„“]$/g, ""),
    };
  }

  const scrollMatch = text.match(/^scrolle?\s+(?:nach\s+)?(unten|oben)/i);
  if (scrollMatch) {
    return {
      kind: "scroll",
      label: scrollMatch[1].toLowerCase() === "unten" ? "Nach unten" : "Nach oben",
      direction: scrollMatch[1].toLowerCase() === "unten" ? "down" : "up",
    };
  }

  const searchMatch = text.match(
    /^(?:suche|such|finde)\s+(?:nach\s+|im\s+web\s+nach\s+|bitte\s+)?(.+)$/i,
  );
  if (searchMatch?.[1]) {
    return { kind: "search", label: "Suche", query: searchMatch[1].trim() };
  }

  return null;
}

function stripEnglishPoliteOpenRequest(text: string): string {
  return text.replace(/^(?:(?:can|could|would|will)\s+you(?:\s+please)?\s+)/i, "");
}

function normalizePointerTokens(text: string): string[] {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

function negatedNavigation(value: string) {
  return (
    normalizePointerTokens(value).some((token) =>
      [
        "nicht",
        "kein",
        "keine",
        "keinen",
        "keinem",
        "keiner",
        "niemals",
        "not",
        "never",
        "no",
        "dont",
      ].includes(token),
    ) || /\bdon['’]t\b/i.test(value)
  );
}

function containsPointerPhrase(textTokens: readonly string[], phraseTokens: readonly string[]) {
  if (!phraseTokens.length || phraseTokens.length > textTokens.length) return false;
  for (let start = 0; start <= textTokens.length - phraseTokens.length; start += 1) {
    if (phraseTokens.every((token, offset) => textTokens[start + offset] === token)) return true;
  }
  return false;
}

function resolvePointerOpenTarget(
  text: string,
  personalApps: readonly MiraPointerPersonalApp[],
  exactOnly = false,
): MiraPointerStep | null {
  const requestedTokens = normalizePointerTokens(text);
  const matchesForTokens = (tokens: readonly string[]) => {
    const requestedName = tokens.join(" ");
    if (!requestedName) return [];
    return personalApps.filter((app) => {
      const installedName = normalizePointerTokens(app.name).join(" ");
      return installedName === requestedName && app.appId.trim();
    });
  };
  const exactMatches = matchesForTokens(requestedTokens);
  if (exactOnly) {
    if (exactMatches.length > 1) {
      return { kind: "unresolved", label: text, reason: "ambiguous_personal_app" };
    }
    const exactPersonalApp = exactMatches[0];
    return exactPersonalApp
      ? {
          kind: "open",
          label: exactPersonalApp.name,
          route: "/marketplace",
          hash: `openMiraApp=${encodeURIComponent(exactPersonalApp.appId)}`,
        }
      : null;
  }
  let descriptorOffset = 0;
  if (requestedTokens[0] === "app") {
    descriptorOffset = 1;
  } else if (
    requestedTokens[1] === "app" &&
    (requestedTokens[0] === "meine" || requestedTokens[0] === "my")
  ) {
    descriptorOffset = 2;
  } else if (
    requestedTokens[1] === "app" &&
    ["die", "den", "das", "der", "the"].includes(requestedTokens[0])
  ) {
    descriptorOffset = 2;
  }
  const descriptorMatches =
    exactMatches.length === 0 && descriptorOffset > 0
      ? matchesForTokens(requestedTokens.slice(descriptorOffset))
      : [];
  const personalMatches = exactMatches.length > 0 ? exactMatches : descriptorMatches;

  if (personalMatches.length > 1) {
    return { kind: "unresolved", label: text, reason: "ambiguous_personal_app" };
  }
  const personalApp = personalMatches[0];
  if (personalApp) {
    return {
      kind: "open",
      label: personalApp.name,
      route: "/marketplace",
      hash: `openMiraApp=${encodeURIComponent(personalApp.appId)}`,
    };
  }

  const route = findPointerRoute(text);
  if (route === "ambiguous") return { kind: "unresolved", label: text, reason: "ambiguous_route" };
  return route ? { kind: "open", label: route.label, route: route.route } : null;
}

function findPointerRoute(text: string) {
  const textTokens = normalizePointerTokens(text);
  const normalizedText = textTokens.join(" ");
  const descriptors = new Set([
    "bitte",
    "please",
    "mein",
    "meine",
    "meinen",
    "meinem",
    "meiner",
    "my",
    "die",
    "den",
    "das",
    "der",
    "the",
    "app",
    "bereich",
  ]);
  const simplified = textTokens.filter((token) => !descriptors.has(token)).join(" ");
  const exactMatches = MIRA_POINTER_ROUTES.filter((entry) =>
    entry.keys.some((key) => {
      const phrase = normalizePointerTokens(key).join(" ");
      return phrase === normalizedText || phrase === simplified;
    }),
  );
  if (exactMatches.length > 1) return "ambiguous" as const;
  if (exactMatches[0]) return exactMatches[0];
  const matches = MIRA_POINTER_ROUTES.filter((entry) =>
    entry.keys.some((key) => containsPointerPhrase(textTokens, normalizePointerTokens(key))),
  );
  // Never pick the first of several different destinations just because of catalogue order.
  return matches.length > 1 ? ("ambiguous" as const) : matches[0];
}

export function findPointerTarget(target: string): HTMLElement | null {
  if (typeof document === "undefined" || !target.trim()) return null;
  const trimmed = target.trim();
  if (/^[#.[]/.test(trimmed)) {
    const bySelector = document.querySelector<HTMLElement>(trimmed);
    if (bySelector) return bySelector;
  }
  const needle = trimmed.toLowerCase();
  const candidates = document.querySelectorAll<HTMLElement>(
    'button, a, [role="button"], input, textarea, select, [role="switch"], [role="tab"], [role="menuitem"], summary, h1, h2, h3',
  );
  let partial: HTMLElement | null = null;
  for (const el of candidates) {
    const label =
      el.getAttribute("aria-label") ||
      (el instanceof HTMLInputElement ? el.placeholder : "") ||
      el.textContent ||
      "";
    const normalized = label.trim().toLowerCase();
    if (!normalized) continue;
    if (normalized === needle) return isVisible(el) ? el : null;
    if (!partial && normalized.includes(needle) && isVisible(el)) partial = el;
  }
  return partial;
}

function isVisible(el: HTMLElement): boolean {
  return el.getClientRects().length > 0;
}

export function centerOfElement(el: Element): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function fireMouse(el: HTMLElement, type: string, x: number, y: number) {
  el.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
    }),
  );
}

export function clickElementLikePointer(el: HTMLElement) {
  const { x, y } = centerOfElement(el);
  el.scrollIntoView({ block: "center", behavior: scrollMotion() });
  fireMouse(el, "pointerover", x, y);
  fireMouse(el, "pointermove", x, y);
  fireMouse(el, "pointerdown", x, y);
  fireMouse(el, "pointerup", x, y);
  fireMouse(el, "click", x, y);
  if (el instanceof HTMLElement && el.tabIndex >= 0) el.focus();
}

export function typeIntoElement(el: HTMLElement, text: string) {
  el.scrollIntoView({ block: "center", behavior: scrollMotion() });
  el.focus();
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const proto =
      el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    setter?.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type MiraPointerConfirm = (label: string, reason: string) => boolean | Promise<boolean>;

function defaultConfirmSensitiveAction(label: string, reason: string): boolean {
  if (typeof window === "undefined") return false;
  return window.confirm(
    `Mira möchte die sensible Aktion „${label}“ ausführen (${reason}). Erlauben?`,
  );
}

export async function runMiraPointerPlan(
  steps: MiraPointerStep[],
  options: { stepDelayMs?: number; confirmSensitive?: MiraPointerConfirm } = {},
): Promise<string[]> {
  const stepDelayMs = options.stepDelayMs ?? 650;
  const confirmSensitive = options.confirmSensitive ?? defaultConfirmSensitiveAction;
  const transcript: string[] = [];
  for (const step of steps) {
    const line = await performMiraPointerStep(step, { confirmSensitive });
    transcript.push(line);
    await wait(stepDelayMs);
  }
  emitMiraPointer({ x: 0, y: 0, label: "", active: false });
  return transcript;
}

function actionLabelOfElement(el: HTMLElement): string {
  return (
    el.getAttribute("aria-label") ||
    (el instanceof HTMLInputElement ? el.placeholder : "") ||
    el.textContent ||
    ""
  ).trim();
}

export async function performMiraPointerStep(
  step: MiraPointerStep,
  options: { confirmSensitive?: MiraPointerConfirm } = {},
): Promise<string> {
  switch (step.kind) {
    case "open": {
      emitMiraPointer({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        label: `Öffne ${step.label}`,
        active: true,
      });
      navigateMiraRoute(step.route, step.hash);
      return `${step.label} geöffnet`;
    }
    case "unresolved":
      emitMiraPointer({ x: 0, y: 0, label: "", active: false });
      return step.reason === "ambiguous_route"
        ? `„${step.label}“ bezeichnet mehrere Alo-Bereiche. Bitte nenne genau einen Bereich.`
        : `„${step.label}“ ist mehrfach installiert. Öffne die gewünschte Version im Marketplace.`;
    case "click": {
      const el = findPointerTarget(step.target);
      if (!el) {
        emitMiraPointer({ x: 0, y: 0, label: "", active: false });
        return `„${step.label}" nicht gefunden`;
      }
      const actionableLabel = actionLabelOfElement(el) || step.label;
      const sensitiveReason = findSensitiveActionLabel(actionableLabel);
      if (sensitiveReason) {
        const confirm = options.confirmSensitive ?? defaultConfirmSensitiveAction;
        const allowed = await confirm(actionableLabel, sensitiveReason);
        if (!allowed) {
          emitMiraPointer({ x: 0, y: 0, label: "", active: false });
          return `Sensible Aktion „${actionableLabel}“ (Kategorie: ${sensitiveReason}) wurde nicht bestätigt — übersprungen`;
        }
      }
      const { x, y } = centerOfElement(el);
      emitMiraPointer({ x, y, label: `Klicke: ${step.label}`, active: true });
      await wait(450);
      clickElementLikePointer(el);
      return `Auf „${step.label}" geklickt`;
    }
    case "type": {
      const el = step.target
        ? findPointerTarget(step.target)
        : (document.activeElement as HTMLElement | null);
      const field =
        el ??
        document.querySelector<HTMLElement>("input:not([type='checkbox']):not([type='radio'])");
      if (!field) {
        emitMiraPointer({ x: 0, y: 0, label: "", active: false });
        return `Kein Eingabefeld für „${step.text}" gefunden`;
      }
      const { x, y } = centerOfElement(field);
      emitMiraPointer({ x, y, label: `Tippe: ${step.text}`, active: true });
      await wait(450);
      typeIntoElement(field, step.text);
      return `„${step.text}" eingegeben`;
    }
    case "scroll": {
      emitMiraPointer({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        label: step.label,
        active: true,
      });
      window.scrollBy({
        top: step.direction === "down" ? window.innerHeight * 0.8 : -window.innerHeight * 0.8,
        behavior: scrollMotion(),
      });
      return step.direction === "down" ? "Nach unten gescrollt" : "Nach oben gescrollt";
    }
    case "search": {
      window.dispatchEvent(new CustomEvent("alo-open", { detail: "search" }));
      await wait(700);
      const dialogInput = document.querySelector<HTMLElement>(
        '[role="dialog"] input, [role="dialog"] input[type="search"]',
      );
      const fallbackInput = Array.from(
        document.querySelectorAll<HTMLInputElement>("input[type='search'], input"),
      ).find((input) => /such/i.test(input.placeholder || ""));
      const field = dialogInput ?? fallbackInput;
      if (!field) return `Suche nach „${step.query}" geöffnet`;
      const { x, y } = centerOfElement(field);
      emitMiraPointer({ x, y, label: `Suche: ${step.query}`, active: true });
      typeIntoElement(field, step.query);
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
      return `Suche nach „${step.query}" ausgeführt`;
    }
  }
}
