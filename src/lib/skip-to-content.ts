/** Elements that count as the page's content, in the order they are written in the page. */
const CONTENT = 'main, [role="main"]';

/**
 * "Zum Inhalt springen": puts the focus on the content of the page that is on screen. A page
 * can hold two layouts of which only one is shown, so the first visible one counts. Without
 * any, the link works as a plain link to its target.
 */
export function skipToContent(event: { preventDefault: () => void }) {
  const content = [...document.querySelectorAll<HTMLElement>(CONTENT)].find(
    (element) => element.getClientRects().length > 0,
  );
  if (!content) return;
  event.preventDefault();
  if (!content.hasAttribute("tabindex")) content.tabIndex = -1;
  content.focus();
}
