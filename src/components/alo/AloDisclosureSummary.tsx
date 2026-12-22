import type { ReactNode } from "react";
import "./alo-disclosure-summary.css";

type AloDisclosureSummaryProps = {
  title: ReactNode;
  meta?: ReactNode;
  className?: string;
};
/** Native details/summary supplies keyboard activation and the true expanded state. */
export function AloDisclosureSummary({ title, meta, className }: AloDisclosureSummaryProps) {
  return (
    <summary className={["alo-disclosure-summary", className].filter(Boolean).join(" ")}>
      <span className="alo-disclosure-label">{title}</span>
      {meta !== undefined && meta !== null && <span className="alo-disclosure-meta">{meta}</span>}
      <svg
        className="alo-disclosure-chevron"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="m8 5 5 5-5 5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </summary>
  );
}
