export type RoundState = "pending" | "accepted" | "declined" | "cancelled" | "completed";
export type RoundResult = "host" | "guest" | "draw";
export type ConnectRound = {
  id: string;
  peer: string;
  host: boolean;
  title: string;
  challenge: string;
  loserOnly: boolean;
  state: RoundState;
  expired: boolean;
  ownResult: RoundResult | null;
  otherReported: boolean;
  ownDone: boolean;
};
export type NewRound = {
  id: string;
  peer: string;
  title: string;
  challenge: string;
  loserOnly: boolean;
};
export type RoundAction = {
  id: string;
  action: "accept" | "decline" | "cancel" | "report" | "challenge_done";
  result?: RoundResult;
};
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const states: readonly RoundState[] = ["pending", "accepted", "declined", "cancelled", "completed"];
const results: readonly RoundResult[] = ["host", "guest", "draw"];
export function parseConnectRounds(value: unknown, owner: string): ConnectRound[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const ids = new Set<string>();
  const list: ConnectRound[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Partial<ConnectRound>;
    if (
      !uuid(r.id) ||
      ids.has(r.id) ||
      !uuid(r.peer) ||
      r.peer === owner ||
      typeof r.host !== "boolean" ||
      typeof r.title !== "string" ||
      !r.title.trim() ||
      r.title.length > 60 ||
      typeof r.challenge !== "string" ||
      r.challenge.length > 120 ||
      typeof r.loserOnly !== "boolean" ||
      !states.includes(r.state as RoundState) ||
      typeof r.expired !== "boolean" ||
      (r.ownResult !== null && !results.includes(r.ownResult as RoundResult)) ||
      typeof r.otherReported !== "boolean" ||
      typeof r.ownDone !== "boolean" ||
      (r.state === "completed" && (!r.ownResult || !r.otherReported)) ||
      (r.ownDone && r.state !== "completed")
    )
      return null;
    ids.add(r.id);
    list.push({
      id: r.id,
      peer: r.peer,
      host: r.host,
      title: r.title,
      challenge: r.challenge,
      loserOnly: r.loserOnly,
      state: r.state!,
      expired: r.expired,
      ownResult: r.ownResult!,
      otherReported: r.otherReported,
      ownDone: r.ownDone,
    });
  }
  return list;
}
export function mayMarkChallenge(round: ConnectRound): boolean {
  return (
    round.state === "completed" &&
    !!round.challenge.trim() &&
    !round.ownDone &&
    (!round.loserOnly ||
      (round.ownResult !== "draw" && round.ownResult !== (round.host ? "host" : "guest")))
  );
}
export function roundNotice(round: ConnectRound) {
  return `Alo Connect · Schachrunde\n${round.title}\nRundencode: ${round.id.slice(0, 8)}\nÖffne Mira → Anhänge und Werkzeuge → Alo Connect → Privates Turnier → Gemeinsame Schachrunde. Nur die bestätigte Einladung gilt.`;
}
type Client = {
  rpc: (
    name: "alo_connect_round_list" | "alo_connect_round_create" | "alo_connect_round_act",
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};
export const asConnectRoundClient = (client: unknown): Client => client as Client;
type Scope = { owner: string; current: () => boolean };
export async function listConnectRounds(client: Client, { owner, current }: Scope) {
  if (!current()) return null;
  try {
    const response = await client.rpc("alo_connect_round_list", { p_expected_user: owner });
    return current() && !response.error ? parseConnectRounds(response.data, owner) : null;
  } catch {
    return null;
  }
}
export async function createConnectRound(
  client: Client,
  { owner, current }: Scope,
  input: NewRound,
) {
  if (
    !current() ||
    !uuid(input.id) ||
    !uuid(input.peer) ||
    input.peer === owner ||
    !input.title.trim() ||
    input.title.length > 60 ||
    input.challenge.length > 120
  )
    return false;
  try {
    const response = await client.rpc("alo_connect_round_create", {
      p_expected_user: owner,
      p_id: input.id,
      p_guest: input.peer,
      p_title: input.title.trim(),
      p_challenge: input.challenge.trim(),
      p_loser_only: input.loserOnly,
    });
    return current() && !response.error && response.data === true;
  } catch {
    return false;
  }
}
export async function actConnectRound(
  client: Client,
  { owner, current }: Scope,
  input: RoundAction,
) {
  if (!current() || !uuid(input.id)) return false;
  try {
    const response = await client.rpc("alo_connect_round_act", {
      p_expected_user: owner,
      p_id: input.id,
      p_action: input.action,
      p_result: input.result ?? null,
    });
    return current() && !response.error && response.data === true;
  } catch {
    return false;
  }
}
