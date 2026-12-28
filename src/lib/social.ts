/**
 * Everything that needs the database part "ALO 2027" (docs/security/alo-2027). Until Hendrik has
 * released it, `socialReady` answers no and Alo shows none of these areas.
 */
import { supabase } from "@/integrations/supabase/client";
import { isBackendMissing, type RpcGateway } from "@/lib/friends/rpc";

const gateway = supabase as unknown as RpcGateway;
const FALLBACK = "Das hat nicht geklappt. Bitte versuche es noch einmal.";
const REASONS: Record<string, string> = {
  registered_account_required: "Dafür brauchst du ein registriertes Konto.",
  not_friends: "Das geht nur mit Freunden.",
  not_allowed: "Dafür hast du keine Berechtigung.",
  contact_unavailable: "Diese Person ist gerade nicht erreichbar.",
  message_withdrawn: "Diese Nachricht wurde zurückgezogen.",
  already_in_club: "Du bist schon in einem Club. Verlasse ihn zuerst.",
  club_full: "Der Club ist voll.",
  list_full: "Diese Liste ist voll.",
  own_app: "Die eigene App kannst du nicht bewerten.",
  too_many_members: "Mehr Personen passen nicht hinein.",
  too_many_lists: "Du hast schon 20 Listen.",
  too_many_challenges: "Du hast schon 10 laufende Challenges.",
  too_many_reports: "Heute sind keine weiteren Meldungen möglich.",
};

export async function callSocial<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await gateway.rpc(name, args);
  if (!error) return data as T;
  const reason = Object.keys(REASONS).find((key) => error.message?.includes(key));
  throw new Error(reason ? REASONS[reason] : FALLBACK);
}

const ABSENT = "alo-social-absent";
let ready: Promise<boolean> | null = null;

/** Asks once per visit. A lost connection is not an answer and is asked again. */
export function socialReady(): Promise<boolean> {
  ready ??= (async () => {
    if (window.sessionStorage.getItem(ABSENT)) return false;
    const { data, error } = await gateway.rpc("alo_2027_features");
    if (error && !isBackendMissing(error)) {
      ready = null;
      return false;
    }
    if (error) window.sessionStorage.setItem(ABSENT, "1");
    return !error && data === 1;
  })().catch(() => {
    ready = null;
    return false;
  });
  return ready;
}

export type SocialOverview = {
  online: boolean;
  receipts: boolean;
  typing: boolean;
  blocked: { id: string; name: string }[];
  invitations: { id: string; club: string; name: string; incoming: boolean; expiresAt: string }[];
  activities: number;
  lists: number;
};
export const loadSocialOverview = () => callSocial<SocialOverview>("social_overview");

export type FeedEntry = {
  workout_id: string;
  name: string;
  own: boolean;
  audience: "friends" | "club";
  exercise_id: string;
  count: number;
  duration_ms: number;
  done_at: string;
};
export type XpEntry = {
  id: number;
  amount: number;
  balance: number;
  reason: string;
  created_at: string;
};
export type CoopChallenge = {
  id: string;
  title: string;
  exercise: string;
  goal: number;
  endsAt: string;
  owner: boolean;
  joined: boolean;
  people: { name: string; own: boolean; joined: boolean; count: number }[];
};
export type SharedList = {
  id: string;
  title: string;
  owner: boolean;
  people: { id: string; name: string; own: boolean }[];
  items: { id: string; text: string; done: boolean }[];
};
export type GroupRole = "owner" | "moderator" | "member";
export type GroupMember = { user_id: string; name: string; role: GroupRole };
export type ChatPeer = {
  user_id: string;
  name: string;
  typing: boolean;
  online: boolean;
  read_at: string | null;
};
export type DeviceSession = {
  id: string;
  device: string | null;
  created_at: string;
  last_used: string;
  current: boolean;
};
export type ContentReport = {
  id: string;
  kind: "message" | "club_post" | "app";
  reason: string;
  note: string;
  excerpt: string;
  status: "open" | "done" | "dismissed";
  created_at: string;
};

export const REPORT_REASONS = [
  ["beleidigung", "Beleidigung oder Hass"],
  ["belaestigung", "Belästigung"],
  ["gefahr", "Gefährliche Inhalte"],
  ["spam", "Spam oder Betrug"],
  ["anderes", "Etwas anderes"],
] as const;

const XP_REASONS: Record<string, string> = {
  opening: "Stand beim Start des Verlaufs",
  on_workout_inserted: "Training",
  micro_challenge_sync: "Micro-Challenge",
  manual: "Korrektur durch Alo",
};
/** Known sources get a name; new ones are still told apart by the function that gave the XP. */
export function xpReason(reason: string): string {
  if (XP_REASONS[reason]) return XP_REASONS[reason];
  if (/darts/.test(reason)) return "Darts";
  if (/battle/.test(reason)) return "Battle";
  if (/achievement/.test(reason)) return "Erfolg";
  if (/challenge/.test(reason)) return "Challenge";
  if (/quest|daily/.test(reason)) return "Tagesaufgabe";
  return `Belohnung (${reason.replaceAll("_", " ")})`;
}

/** Browser and system from the sign-in, nothing guessed beyond that. */
export function deviceName(agent: string | null): string {
  if (!agent) return "Unbekanntes Gerät";
  const system = /iPhone|iPad/.test(agent)
    ? "iPhone oder iPad"
    : /Android/.test(agent)
      ? "Android"
      : /Windows/.test(agent)
        ? "Windows"
        : /Mac OS/.test(agent)
          ? "Mac"
          : /Linux/.test(agent)
            ? "Linux"
            : "Unbekanntes System";
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\/|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome\/|CriOS/.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "";
  return browser ? `${browser} · ${system}` : system;
}

/** The text of the last own message: read by whom, only when everybody agreed to share it. */
export function readReceipt(
  peers: readonly ChatPeer[],
  lastOwn: { created_at: string } | undefined,
  group: boolean,
): string {
  if (!lastOwn) return "";
  const readers = peers.filter(
    (peer) => peer.read_at && Date.parse(peer.read_at) >= Date.parse(lastOwn.created_at),
  );
  if (!readers.length) return "";
  return group ? `Gelesen von ${readers.map((peer) => peer.name).join(", ")}` : "Gelesen";
}

export function presenceText(peers: readonly ChatPeer[], group: boolean): string {
  const typing = peers.filter((peer) => peer.typing);
  if (typing.length)
    return group
      ? `${typing.map((peer) => peer.name).join(", ")} ${typing.length > 1 ? "schreiben" : "schreibt"} …`
      : "Schreibt …";
  const online = peers.filter((peer) => peer.online).length;
  return online ? (group ? `${online} online` : "Online") : "";
}
