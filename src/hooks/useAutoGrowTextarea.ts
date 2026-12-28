import { useEffect, type RefObject } from "react";

/**
 * React mirrors every keystroke into the field's default text. That swaps a text node, and with
 * Alo's many :has() rules the browser then styles the whole page anew. The mirror serves no one:
 * these forms are never reset, so the default simply follows the value.
 */
function skipDefaultTextMirror(node: HTMLTextAreaElement) {
  if (Object.hasOwn(node, "defaultValue")) return;
  Object.defineProperty(node, "defaultValue", {
    configurable: true,
    get: () => node.value,
    set: () => {},
  });
}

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
    skipDefaultTextMirror(node);
    // Browsers that size the field themselves need no measuring, which would lay out the
    // whole page on every keystroke.
    if (globalThis.CSS?.supports?.("field-sizing", "content")) {
      node.style.setProperty("field-sizing", "content");
      node.style.maxHeight = `${max}px`;
      return;
    }
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, max)}px`;
  }, [field, max, revision, value]);
}
