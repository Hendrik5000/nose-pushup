import type { AloCodeState } from "@/lib/alo-code/session";

/** Something would be lost if the tab were closed or the repository let go now. */
export const hasUnsavedWork = ({
  busy,
  changes,
  published,
  work,
  interruption,
}: Pick<AloCodeState, "busy" | "changes" | "published" | "work" | "interruption">): boolean =>
  busy === "running" ||
  busy === "publishing" ||
  busy === "restoring" ||
  interruption !== null ||
  (changes.length > 0 && !(published && Boolean(work?.url)));
