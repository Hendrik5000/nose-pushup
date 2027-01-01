import { MiraMark } from "./MiraMark";

/** Existing motion surfaces use the same sign as the Mira Dock. */
export function MiraSpark({ onDark = false }: { onDark?: boolean } = {}) {
  return <MiraMark onDark={onDark} />;
}
