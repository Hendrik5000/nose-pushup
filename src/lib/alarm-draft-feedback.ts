import { alarmDays, sameAlarmDays } from "./alarm";

export type AlarmDraft = { time: string; enabled: boolean; days?: readonly number[] };

/** Draft differences are independent of the stored alarm's runtime metadata. */
export function getAlarmDraftFeedback(saved: AlarmDraft, draft: AlarmDraft, hasSaved: boolean) {
  const changed =
    saved.time !== draft.time ||
    saved.enabled !== draft.enabled ||
    !sameAlarmDays(alarmDays(saved), draft.days ?? alarmDays({}));
  return { changed, pending: changed || !hasSaved };
}

/** Own only this page's preview. A late start must stop itself, never a newer run. */
export function createAlarmPreviewGuard() {
  let epoch = 0;
  let active: number | null = null;
  let stop: (() => void) | null = null;
  return {
    isActive: () => active !== null,
    isCurrent: (ticket: number) => active === ticket,
    begin() {
      if (active !== null) return null;
      active = ++epoch;
      return active;
    },
    accept(ticket: number, stopPreview: () => void) {
      if (active !== ticket) {
        stopPreview();
        return false;
      }
      stop = stopPreview;
      return true;
    },
    finish(ticket?: number) {
      if (ticket !== undefined && active !== ticket) return false;
      if (active === null) return false;
      active = null;
      const previous = stop;
      stop = null;
      previous?.();
      return true;
    },
  };
}
