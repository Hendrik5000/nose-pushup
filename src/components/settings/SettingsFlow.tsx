import type { ReactNode } from "react";

/** One continuous category page; controls stay mounted without duplicate navigation. */
export function SettingsFlow({ children }: { children: ReactNode }) {
  return <div className="settings-flow">{children}</div>;
}
