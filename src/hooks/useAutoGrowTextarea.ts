import { useEffect, type RefObject } from "react";

/** Lets a one-line field grow with its text up to `max` pixels, then it scrolls. */
export function useAutoGrowTextarea(
  field: RefObject<HTMLTextAreaElement | null>,
  value: string,
  max: number,
  /** Any other reason to measure again, such as the field coming back. */
  revision?: unknown,
) {
  useEffect(() => {
    const node = field.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, max)}px`;
  }, [field, max, revision, value]);
}
