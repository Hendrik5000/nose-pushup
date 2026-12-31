export type SecretDrop = {
  id: string;
  senderId: string;
  opensAt: string;
  createdAt: string;
  released: boolean;
  body: string | null;
};

const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function validSecretDropTime(time: number, now: number) {
  return Number.isFinite(time) && time >= now + 60_000 && time <= now + 366 * 86_400_000;
}

/** Never expose an unexpected early body, even if a server response is malformed. */
export function parseSecretDrops(value: unknown, owner: string, peer: string): SecretDrop[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const ids = new Set<string>();
  const result: SecretDrop[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const drop = raw as Partial<SecretDrop>;
    if (
      !uuid(drop.id) ||
      ids.has(drop.id) ||
      (drop.senderId !== owner && drop.senderId !== peer) ||
      typeof drop.opensAt !== "string" ||
      !Number.isFinite(Date.parse(drop.opensAt)) ||
      typeof drop.createdAt !== "string" ||
      !Number.isFinite(Date.parse(drop.createdAt)) ||
      typeof drop.released !== "boolean" ||
      (drop.released
        ? typeof drop.body !== "string" || !drop.body.trim() || drop.body.length > 500
        : drop.body !== null)
    )
      return null;
    ids.add(drop.id);
    result.push(drop as SecretDrop);
  }
  return result;
}

export type DropDraft = { id: string; opensAt: string; body: string };
type Client = {
  rpc: (
    name:
      | "alo_nexus_secret_drop_list"
      | "alo_nexus_secret_drop_create"
      | "alo_nexus_secret_drop_remove",
    args: {
      p_expected_user: string;
      p_conversation: string;
      p_id?: string;
      p_opens_at?: string;
      p_body?: string;
    },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};
export const asSecretDropClient = (value: unknown): Client => value as Client;

export async function listSecretDrops(
  client: Client,
  owner: string,
  peer: string,
  conversation: string,
  current: () => boolean,
) {
  if (!current()) return null;
  try {
    const response = await client.rpc("alo_nexus_secret_drop_list", {
      p_expected_user: owner,
      p_conversation: conversation,
    });
    return !current() || response.error ? null : parseSecretDrops(response.data, owner, peer);
  } catch {
    return null;
  }
}

export async function createSecretDrop(
  client: Client,
  owner: string,
  conversation: string,
  draft: DropDraft,
  current: () => boolean,
) {
  if (!current() || !uuid(draft.id) || !draft.body.trim() || draft.body.length > 500) return false;
  try {
    const response = await client.rpc("alo_nexus_secret_drop_create", {
      p_expected_user: owner,
      p_conversation: conversation,
      p_id: draft.id,
      p_opens_at: draft.opensAt,
      p_body: draft.body,
    });
    return current() && !response.error && response.data === true;
  } catch {
    return false;
  }
}

export async function removeSecretDrop(
  client: Client,
  owner: string,
  conversation: string,
  id: string,
  current: () => boolean,
) {
  if (!current() || !uuid(id)) return false;
  try {
    const response = await client.rpc("alo_nexus_secret_drop_remove", {
      p_expected_user: owner,
      p_conversation: conversation,
      p_id: id,
    });
    return current() && !response.error && response.data === true;
  } catch {
    return false;
  }
}
