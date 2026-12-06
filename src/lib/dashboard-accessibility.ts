export function focusFirstDashboardWidgetChoice(
  expanded: boolean,
  firstChoice: Pick<HTMLButtonElement, "focus"> | null,
): void {
  if (expanded) firstChoice?.focus();
}
