import { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";
import { UNDO_OFFER_EVENT, UNDO_TIME, type UndoOffer } from "@/lib/undo";
import "./undo-bar.css";

/** Belongs into every dialog in which something can be removed. */
export function UndoBar() {
  const [offer, setOffer] = useState<(Partial<UndoOffer> & { message: string }) | null>(null);
  useEffect(() => {
    const take = (event: Event) => {
      event.preventDefault();
      setOffer((event as CustomEvent<UndoOffer>).detail);
    };
    window.addEventListener(UNDO_OFFER_EVENT, take);
    return () => window.removeEventListener(UNDO_OFFER_EVENT, take);
  }, []);
  useEffect(() => {
    if (!offer) return;
    const timer = window.setTimeout(() => setOffer(null), UNDO_TIME);
    return () => window.clearTimeout(timer);
  }, [offer]);
  return (
    <div className="alo-undo-bar" role="status" hidden={!offer}>
      <span>{offer?.message}</span>
      {offer?.undo && (
        <button
          type="button"
          onClick={() => {
            try {
              offer.undo!();
              setOffer(null);
            } catch (error) {
              setOffer({
                message: error instanceof Error ? error.message : "Das ging nicht mehr.",
              });
            }
          }}
        >
          <Undo2 aria-hidden="true" /> Rückgängig
        </button>
      )}
    </div>
  );
}
