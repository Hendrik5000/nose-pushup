import type { AloCodeState } from "@/lib/alo-code/session";

/** Something would be lost if the tab were closed or the repository let go now. */
export const hasUnsavedWork = ({ busy, changes, published, work }: AloCodeState): boolean =>
  busy === "running" ||
  busy === "publishing" ||
  (changes.length > 0 && !(published && Boolean(work?.url)));
