import type { ReactNode } from "react";
import { useSocialReady } from "./useSocialReady";

/** Shows an area only once the database supports it, so nobody meets a button without effect. */
export function SocialArea({ children }: { children: ReactNode }) {
  return useSocialReady() ? <>{children}</> : null;
}
