export type BlindPoll = {
  id: string;
  question: string;
  mine: boolean;
  closed: boolean;
  expired: boolean;
  voted: boolean;
  yes: number | null;
  no: number | null;
};

const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function parseBlindPolls(value: unknown): BlindPoll[] | null {
  if (!Array.isArray(value) || value.length > 50) return null;
  const ids = new Set<string>();
  const result: BlindPoll[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const p = raw as Partial<BlindPoll>;
    if (
      !uuid(p.id) ||
      ids.has(p.id) ||
      typeof p.question !== "string" ||
      !p.question.trim() ||
      p.question.length > 160 ||
      typeof p.mine !== "boolean" ||
      typeof p.closed !== "boolean" ||
      typeof p.expired !== "boolean" ||
      typeof p.voted !== "boolean" ||
      (p.closed && p.voted) ||
      (!(p.yes === null && p.no === null) &&
        !(p.closed && count(p.yes) && count(p.no) && p.yes + p.no >= 3))
    )
      return null;
    ids.add(p.id);
    // Pick the exact fields; a malformed extra field can never reach the UI.
    result.push({
      id: p.id,
      question: p.question,
      mine: p.mine,
      closed: p.closed,
      expired: p.expired,
      voted: p.voted,
      yes: p.yes as number | null,
      no: p.no as number | null,
    });
  }
  return result;
}

type Client = {
  rpc: (
    name:
      | "alo_nexus_blind_vote_list"
      | "alo_nexus_blind_vote_create"
      | "alo_nexus_blind_vote_cast"
      | "alo_nexus_blind_vote_close",
    args: {
      p_expected_user: string;
      p_conversation: string;
      p_id?: string;
      p_question?: string;
      p_choice?: boolean;
    },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};
export const asBlindVoteClient = (value: unknown): Client => value as Client;
type Scope = { owner: string; conversation: string; current: () => boolean };
export async function listBlindPolls(client: Client, { owner, conversation, current }: Scope) {
  if (!current()) return null;
  try {
    const response = await client.rpc("alo_nexus_blind_vote_list", {
      p_expected_user: owner,
      p_conversation: conversation,
    });
    return current() && !response.error ? parseBlindPolls(response.data) : null;
  } catch {
    return null;
  }
}
export type VoteAction =
  | { kind: "create"; id: string; question: string }
  | { kind: "cast"; id: string; choice: boolean }
  | { kind: "close"; id: string };
export async function submitBlindVote(
  client: Client,
  { owner, conversation, current }: Scope,
  action: VoteAction,
) {
  if (
    !current() ||
    !uuid(action.id) ||
    (action.kind === "create" && (!action.question.trim() || action.question.length > 160))
  )
    return false;
  try {
    const args = { p_expected_user: owner, p_conversation: conversation, p_id: action.id };
    const response =
      action.kind === "create"
        ? await client.rpc("alo_nexus_blind_vote_create", {
            ...args,
            p_question: action.question.trim(),
          })
        : action.kind === "cast"
          ? await client.rpc("alo_nexus_blind_vote_cast", { ...args, p_choice: action.choice })
          : await client.rpc("alo_nexus_blind_vote_close", args);
    return current() && !response.error && response.data === true;
  } catch {
    return false;
  }
}
