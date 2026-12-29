/**
 * Escape closes only the open list of a `<select>`, not the window around it. Windows listen for
 * the key on the document and would take it first; the browser itself still closes the list.
 */
export function watchOpenChoices(): (() => void) | undefined {
  if (!globalThis.CSS?.supports?.("selector(select:open)")) return;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && document.querySelector("select:open")) event.stopPropagation();
  };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
