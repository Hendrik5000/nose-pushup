/** Browsers that know this size a text field by themselves (`src/alo-fields.css`). */
export function fieldsGrowByThemselves(): boolean {
  return !!globalThis.CSS?.supports?.("field-sizing", "content");
}

/** As tall as the text; a `max-height` from the styles still holds. */
export function fitField(node: HTMLTextAreaElement) {
  node.style.height = "auto";
  // Hidden fields have no height yet. They are measured once they get the focus.
  if (!node.scrollHeight) return;
  const borders = node.offsetHeight - node.clientHeight;
  node.style.height = `${node.scrollHeight + borders}px`;
}

/** For browsers without `field-sizing`: keeps every text field on the page as tall as its text. */
export function watchTextFields(): (() => void) | undefined {
  if (fieldsGrowByThemselves()) return;
  const onField = ({ target }: Event) => {
    if (target instanceof HTMLTextAreaElement) fitField(target);
  };
  // React writes a new value into the field's own text as well, so this also sees a text that
  // was filled in or cleared by a button.
  const changes = new MutationObserver((records) => {
    const fields = new Set<HTMLTextAreaElement>();
    for (const { target, addedNodes } of records) {
      const owner = target instanceof Element ? target : target.parentElement;
      const field = owner?.closest("textarea");
      if (field) fields.add(field);
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node instanceof HTMLTextAreaElement) fields.add(node);
        else for (const inner of node.querySelectorAll("textarea")) fields.add(inner);
      }
    }
    fields.forEach(fitField);
  });
  document.querySelectorAll("textarea").forEach(fitField);
  document.addEventListener("input", onField);
  document.addEventListener("focusin", onField);
  changes.observe(document.body, { childList: true, characterData: true, subtree: true });
  return () => {
    document.removeEventListener("input", onField);
    document.removeEventListener("focusin", onField);
    changes.disconnect();
  };
}
