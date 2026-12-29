import { toast } from "sonner";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedUndo } from "./undo-scope";

export type UndoOffer = { message: string; undo: () => void };
export const UNDO_OFFER_EVENT = "alo-offer-undo";
export const UNDO_TIME = 7000;

/** Removing happens at once; for a few seconds it can be taken back. */
export function offerUndo(message: string, undo: () => void) {
  const current = () => ({ owner: getAloOwner(), epoch: getAloOwnerEpoch() });
  const guardedUndo = scopedUndo(current(), current, undo);
  // An open dialog covers notices behind it, so it shows the offer itself.
  const taken = !window.dispatchEvent(
    new CustomEvent<UndoOffer>(UNDO_OFFER_EVENT, {
      cancelable: true,
      detail: { message, undo: guardedUndo },
    }),
  );
  if (taken) return;
  toast(message, {
    duration: UNDO_TIME,
    action: {
      label: "Rückgängig",
      onClick: () => {
        try {
          guardedUndo();
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Das ging nicht mehr.");
        }
      },
    },
  });
}
