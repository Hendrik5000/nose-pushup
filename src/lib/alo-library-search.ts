export const ALO_LIBRARY_QUERY_LIMIT = 100;
type QueryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function queryKey(userId: string): string | null {
  return userId ? `alo-library-query-v1:${encodeURIComponent(userId)}` : null;
}

export function libraryQueryStorage(): QueryStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readLibraryQuery(storage: QueryStorage | null, userId: string): string {
  const key = queryKey(userId);
  if (!key || !storage) return "";
  try {
    return (storage.getItem(key) ?? "").slice(0, ALO_LIBRARY_QUERY_LIMIT);
  } catch {
    return "";
  }
}

export function saveLibraryQuery(storage: QueryStorage | null, userId: string, value: string) {
  const key = queryKey(userId);
  if (!key || !storage) return;
  try {
    if (value.trim()) storage.setItem(key, value.slice(0, ALO_LIBRARY_QUERY_LIMIT));
    else storage.removeItem(key);
  } catch {
    // The search continues in component state when browser storage is disabled.
  }
}
