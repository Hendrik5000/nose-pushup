import type { ConsentPort, ConsentState } from "./ClubLeagueConsent";

type Result<T> = PromiseLike<{ data: T; error: unknown }>;
type UpdateQuery = Result<unknown> & { eq: (field: string, value: string) => UpdateQuery };
// Deliberately narrow capability: no general SQL, no service key and no other account's data.
export type ConsentClient = {
  auth: { getUser: () => Result<{ user: { id: string } | null }> };
  rpc: (fn: "club_league_consent", input: { _club_id: string }) => Result<unknown>;
  from: (table: "clubs" | "club_members") => {
    update: (values: Record<string, boolean>) => UpdateQuery;
  };
};
export function createConsentPort(client: ConsentClient): ConsentPort {
  const verify = async (accountId: string) => {
    const { data, error } = await client.auth.getUser();
    if (error || !accountId || data.user?.id !== accountId) throw new Error("Account changed");
  };
  return {
    async read(accountId, clubId): Promise<ConsentState> {
      await verify(accountId);
      const { data, error } = await client.rpc("club_league_consent", { _club_id: clubId });
      await verify(accountId);
      if (error || !Array.isArray(data) || data.length !== 1)
        throw new Error("Consent unavailable");
      const row = data[0];
      if (
        !row ||
        typeof row.club_public !== "boolean" ||
        typeof row.activity_public !== "boolean" ||
        typeof row.owner !== "boolean"
      )
        throw new Error("Consent unavailable");
      return { clubPublic: row.club_public, activityPublic: row.activity_public, owner: row.owner };
    },
    async write(accountId, clubId, kind, value) {
      await verify(accountId);
      const result =
        kind === "club"
          ? await client
              .from("clubs")
              .update({ league_public: value })
              .eq("id", clubId)
              .eq("owner_id", accountId)
          : await client
              .from("club_members")
              .update({ league_activity_public: value })
              .eq("club_id", clubId)
              .eq("user_id", accountId);
      if (result.error) throw new Error("Consent write failed");
      await verify(accountId);
      // The panel must read the authoritative state before confirming success.
    },
  };
}
