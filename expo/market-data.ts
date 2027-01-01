const text = (v: unknown, n = 1000): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= n;
const array = (v: any, n: number, check: (x: any) => boolean) =>
  Array.isArray(v) && v.length > 0 && v.length <= n && v.every(check);
export function supportedBlock(b: any) {
  if (!b || typeof b !== "object") return false;
  switch (b.type) {
    case "divider":
      return true;
    case "heading":
    case "paragraph":
      return text(b.text, 4000);
    case "list":
    case "checklist":
      return (b.type === "list" || text(b.title)) && array(b.items, 100, (x) => text(x));
    case "stats":
      return array(b.items, 24, (x) => text(x?.label) && text(x?.value));
    case "timer":
      return text(b.title) && Number.isInteger(b.seconds) && b.seconds > 0 && b.seconds <= 86400;
    case "calculator":
      return (
        text(b.title) &&
        array(
          b.inputs,
          12,
          (x) =>
            text(x?.id, 60) &&
            /^[a-zA-Z][a-zA-Z0-9_]*$/.test(x.id) &&
            text(x.label) &&
            typeof x.unit === "string",
        ) &&
        array(
          b.results,
          12,
          (x) =>
            text(x?.label) &&
            typeof x.unit === "string" &&
            Number.isInteger(x.decimals) &&
            x.decimals >= 0 &&
            x.decimals <= 10,
        )
      );
    case "entry-log":
      return (
        text(b.title) &&
        text(b.submitLabel) &&
        array(b.fields, 5, (f) => text(f?.label) && ["date", "number", "text"].includes(f.type))
      );
    default:
      return false;
  }
}
export function readManifest(m: any) {
  if (
    !m ||
    ![1, 2, 3, 4].includes(m.schemaVersion) ||
    !text(m.name, 150) ||
    !text(m.description, 2000) ||
    !Array.isArray(m.blocks) ||
    m.blocks.length > 12 ||
    JSON.stringify(m).length > 16384
  )
    return null;
  const quiz = m.game;
  const validQuiz =
    quiz?.type === "quiz" &&
    text(quiz.title) &&
    array(
      quiz.questions,
      12,
      (q) =>
        text(q?.prompt) &&
        array(q.choices, 4, (x) => text(x)) &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < q.choices.length,
    );
  return {
    name: m.name,
    description: m.description,
    blocks: m.blocks.map((b: any) => (supportedBlock(b) ? b : null)),
    quiz: validQuiz ? quiz : null,
  };
}
export async function marketRemote(db: any, uid: string, shared: boolean, loadFriends: any) {
  async function verify() {
    const {
      data: { session },
    } = await db.auth.getSession();
    if (!session || session.user.id !== uid || session.user.is_anonymous)
      throw Error("Konto nicht bestätigt");
  }
  await verify();
  let result,
    contacts: any[] = [];
  if (shared) {
    [result, contacts] = await Promise.all([
      db
        .from("friend_app_shares")
        .select("id,sharer_id,manifest,created_at")
        .order("created_at", { ascending: false })
        .limit(64),
      loadFriends(db, uid),
    ]);
  } else {
    const check = await db.rpc("has_global_role", { p_role_name: "admin" });
    if (check.error || check.data !== true) return [];
    await verify();
    result = await db.rpc("list_marketplace_current_apps");
  }
  if (result.error || !Array.isArray(result.data)) throw Error("Laden fehlgeschlagen");
  await verify();
  const items = [];
  for (const r of result.data) {
    const id = shared ? r?.id : r?.app_id;
    if (!text(id, 64) || !/^[a-z0-9-]+$/i.test(id)) continue;
    const friend = shared && contacts.find((c) => c.id === r.sharer_id && c.id !== uid);
    if (shared && !friend) continue;
    const manifest = readManifest(r.manifest);
    if (!manifest) continue;
    items.push({
      ...manifest,
      id: (shared ? "share." : "admin.") + id,
      publisher: shared ? friend.display_name || "ein Freund" : "Alo",
      version: shared ? null : r.version,
      shared,
    });
  }
  return items;
}
