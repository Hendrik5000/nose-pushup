import { useEffect, useState } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { getAloOwner } from "@/lib/alo-store";
import { useAskMira } from "./use-ask-mira";
import "./mira-start.css";

const LIMIT = 1500;
type Marked = { text: string; x: number; y: number };

/** The marked words, unless they are private input or belong to a dialog, menu or the dock. */
function readMarked(): Marked | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element?.closest("main")) return null;
  if (element.closest('input, textarea, [contenteditable], [role="dialog"], nav, .alo-browser'))
    return null;
  const text = selection.toString().replace(/\s+/g, " ").trim();
  if (text.length < 3) return null;
  const box = range.getBoundingClientRect();
  if (!box.width || box.bottom < 0 || box.top > window.innerHeight) return null;
  return {
    text: text.slice(0, LIMIT),
    x: Math.max(80, Math.min(window.innerWidth - 80, box.left + box.width / 2)),
    // Below the words: the phone's own menu stands above them.
    y: Math.min(window.innerHeight - 140, box.bottom + 14),
  };
}

/** Words marked anywhere can go into Mira's field. They are sent only from there. */
export function MiraSelection({ userId }: { userId: string }) {
  const askMira = useAskMira(userId);
  const [marked, setMarked] = useState<Marked | null>(null);
  useEffect(() => {
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      if (window.getSelection()?.isCollapsed !== false) setMarked(null);
      else timer = window.setTimeout(() => setMarked(readMarked()), 220);
    };
    const hide = () => setMarked(null);
    document.addEventListener("selectionchange", later);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", later);
      window.removeEventListener("scroll", hide, { capture: true });
    };
  }, []);
  if (!marked) return null;
  const ask = () => {
    if (getAloOwner() !== userId) return;
    try {
      const text = `„${marked.text}“\n\n`;
      void askMira(text);
      window.getSelection()?.removeAllRanges();
      setMarked(null);
    } catch {
      setMarked(null);
    }
  };
  return (
    <button
      type="button"
      className="mira-ask-marked"
      style={{ left: marked.x, top: marked.y }}
      // Pressing must not clear the words first.
      onPointerDown={(event) => event.preventDefault()}
      onClick={ask}
    >
      <MessageCircleQuestion aria-hidden="true" /> Mira fragen
    </button>
  );
}
