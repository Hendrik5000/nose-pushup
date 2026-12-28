import type { SVGProps } from "react";
import { useBrowserBar } from "@/lib/browser-bar";

/** Tab-Symbol mit der Zahl der offenen Tabs. */
export function BrowserTabsIcon(props: SVGProps<SVGSVGElement>) {
  const { tabCount } = useBrowserBar();
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" strokeWidth="1.9" />
      <text
        key={tabCount}
        className="alo-browser-count"
        x="12"
        y="16"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        {tabCount}
      </text>
    </svg>
  );
}
