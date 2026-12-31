import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** Only an owner/repository identifier (or explicit empty), never a URL, query, token, or credentials. */
export function validCodeRepository(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value === "" ||
      (/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(value) &&
        !/\/\.{1,2}$/.test(value)))
  );
}
export const codeRepositoryKey = (owner: string) => scopedStorageKey("alo-code-repository", owner);
type Store = Pick<Storage, "getItem" | "setItem">;
export function readCodeRepository(owner: string, storage: Store): string | null {
  const saved = storage.getItem(codeRepositoryKey(owner));
  if (saved !== null) {
    if (!validCodeRepository(saved)) throw Error("Ungültiges lokal gespeichertes Repository.");
    return saved;
  }
  // Existing versions saved only after successful connection in an exact-account setup.
  // Import just the validated repository identifier; never copy the setup object or its fields.
  try {
    const previous = JSON.parse(storage.getItem("alo-code-setup:" + owner) ?? "null") as {
      repository?: unknown;
    } | null;
    return validCodeRepository(previous?.repository) && previous.repository !== ""
      ? previous.repository
      : null;
  } catch {
    return null;
  }
}
export function writeCodeRepository(owner: string, value: unknown, storage: Store) {
  if (!validCodeRepository(value)) throw Error("Ungültiges Repository.");
  storage.setItem(codeRepositoryKey(owner), value);
}
