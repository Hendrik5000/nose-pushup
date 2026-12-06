export function focusFirstDashboardWidgetChoice(
  expanded: boolean,
  firstChoice: Pick<HTMLButtonElement, "focus"> | null,
): void {
  if (expanded) firstChoice?.focus();
}

export function dashboardWidgetPositionAnnouncement(
  widgetLabel: string,
  position: number,
  total: number,
): string {
  return `${widgetLabel}, Position ${position} von ${total}.`;
}
