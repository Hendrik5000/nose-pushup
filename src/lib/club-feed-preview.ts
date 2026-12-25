export type ClubPostPreview = {
  userId: string;
  generation: number;
  clubId: string;
  clubName: string;
  body: string;
};

type Account = { userId: string | null; generation: number };
type ClubTarget = { id: string; name: string };

export function createClubPostPreview(
  account: Account,
  club: ClubTarget | null,
  message: string,
): ClubPostPreview | null {
  const body = message.trim().slice(0, 280);
  if (!account.userId || !club || !body) return null;
  return {
    userId: account.userId,
    generation: account.generation,
    clubId: club.id,
    clubName: club.name,
    body,
  };
}

export function matchesClubPostPreview(
  preview: ClubPostPreview,
  account: Account,
  club: ClubTarget | null,
  message: string,
): boolean {
  const current = createClubPostPreview(account, club, message);
  return Boolean(
    current &&
      preview.userId === current.userId &&
      preview.generation === current.generation &&
      preview.clubId === current.clubId &&
      preview.clubName === current.clubName &&
      preview.body === current.body,
  );
}

export function filterClubPosts<T extends { user_id: string }>(
  posts: readonly T[],
  owner: string | null,
  ownOnly: boolean,
): T[] {
  return ownOnly
    ? posts.filter((post) => owner !== null && post.user_id === owner)
    : [...posts];
}

export function searchClubPosts<T extends { body: string }>(
  posts: readonly T[],
  query: string,
): T[] {
  const normalize = (text: string) =>
    text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("de");
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return posts.filter((post) => {
    const body = normalize(post.body);
    return terms.every((term) => body.includes(term));
  });
}
