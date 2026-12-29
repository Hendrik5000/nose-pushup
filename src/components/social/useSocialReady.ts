import { useEffect, useState } from "react";
import { socialReady } from "@/lib/social";

export function useSocialReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void socialReady().then((value) => active && setReady(value));
    return () => {
      active = false;
    };
  }, []);
  return ready;
}
