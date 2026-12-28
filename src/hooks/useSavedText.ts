import { useCallback, useEffect, useRef, useState } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";

const read = (key: string | null) => {
  try {
    return key ? (window.localStorage.getItem(key) ?? "") : "";
  } catch {
    return "";
  }
};
const write = (key: string, text: string) => {
  try {
    if (text) window.localStorage.setItem(key, text);
    else window.localStorage.removeItem(key);
  } catch {
    /* Without storage the text simply lives as long as the page. */
  }
};

/**
 * An unsent text that is still there after a restart. It stays on this device, belongs to one
 * account and is gone as soon as the field is emptied, so sending clears it.
 */
export function useSavedText(name: string, userId: string | null | undefined) {
  const key = userId ? scopedStorageKey(`alo-unsent:${name}`, userId) : null;
  const [text, setText] = useState("");
  const current = useRef(key);
  current.current = key;
  useEffect(() => setText(read(key)), [key]);
  const change = useCallback((next: string) => {
    setText(next);
    if (current.current) write(current.current, next);
  }, []);
  return [text, change] as const;
}
