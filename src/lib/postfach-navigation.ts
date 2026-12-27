/** Only the sections actually mounted in the Postfach can be navigation targets. */
const POSTFACH_SECTIONS = [
  "postfach-open",
  "postfach-reminders",
  "postfach-history",
  "postfach-add",
] as const;

export function getMountedPostfachSections(root: Pick<Document, "getElementById">) {
  return POSTFACH_SECTIONS.filter((id) => {
    const node = root.getElementById(id);
    return node?.closest(".alo-postfach-page") && !node.closest("[hidden]");
  });
}

export function samePostfachSections(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
