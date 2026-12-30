import { useEffect, type RefObject } from "react";
import { fieldsGrowByThemselves, fitField } from "@/lib/grow-fields";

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

/** Lets the field take the whole width, with the buttons below it, once a second line begins. */
function watchLines(node: HTMLTextAreaElement, row: HTMLElement) {
  const size = new ResizeObserver(() => {
    if (row.hasAttribute("data-tall")) return;
    const { lineHeight, paddingTop, paddingBottom, fontSize } = getComputedStyle(node);
    const text = node.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
    if (!node.value || text < parseFloat(lineHeight) * 1.6) return;
    // Back to one row only when the text surely fits there again, or it would flip to and fro.
    const fits = Math.floor(node.clientWidth / (parseFloat(fontSize) * 0.65));
    row.dataset.tall = String(Math.max(1, Math.min(fits, node.value.length)));
  });
  size.observe(node);
  return () => {
    size.disconnect();
    row.removeAttribute("data-tall");
  };
}

/**
 * For the fields of a chat, where every keystroke counts. All text fields grow with their text
 * (`src/alo-fields.css`); this one also spares the page the work described above and moves the
 * buttons below a longer text (`data-tall` on the row around the field).
 */
export function useAutoGrowTextarea(
  field: RefObject<HTMLTextAreaElement | null>,
  value: string,
  /** Any other reason to measure again, such as the field coming back. */
  revision?: unknown,
) {
  useEffect(() => {
    const node = field.current;
    const row = node?.parentElement;
    if (node && row) return watchLines(node, row);
  }, [field, revision]);
  useEffect(() => {
    const node = field.current;
    if (!node) return;
    skipDefaultTextMirror(node);
    const row = node.parentElement;
    const tall = Number(row?.dataset.tall ?? 0);
    if (tall && value.length < tall && !value.includes("\n")) row?.removeAttribute("data-tall");
    if (!fieldsGrowByThemselves()) fitField(node);
  }, [field, revision, value]);
}
