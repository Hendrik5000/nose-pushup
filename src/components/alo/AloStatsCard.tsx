import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { trendSegments, type TrendSample } from "@/lib/stat-card-trend";
import "./alo-stats-card.css";

type StatsCardProps = {
  title: string;
  value: ReactNode;
  detail?: ReactNode;
  icon: LucideIcon;
  change?: { label: string; direction: "up" | "down" | "flat" };
  trend?: { samples: readonly TrendSample[]; label: string };
};

/** The compact StatsCard pattern, using Alo's theme and motion tokens instead of an extra library. */
export function AloStatsCard({ title, value, detail, icon: Icon, change, trend }: StatsCardProps) {
  const segments = trend ? trendSegments(trend.samples) : [];
  const Direction =
    change?.direction === "up"
      ? ArrowUpRight
      : change?.direction === "down"
        ? ArrowDownRight
        : Minus;
  return (
    <div className="alo-stat-card">
      <dt className="alo-stat-card-title">
        <span>{title}</span>
        <Icon aria-hidden="true" size={17} />
      </dt>
      <dd className="alo-stat-card-value">{value}</dd>
      {detail && <dd className="alo-stat-card-detail">{detail}</dd>}
      {change && (
        <dd className="alo-stat-card-change">
          <Direction aria-hidden="true" size={14} />
          <span>{change.label}</span>
        </dd>
      )}
      {trend && segments.length > 0 && (
        <dd className="alo-stat-card-trend">
          <svg viewBox="0 0 96 28" role="img" aria-label={trend.label}>
            {segments.map((points, index) => (
              <polyline
                key={index}
                points={points}
                fill="none"
                vectorEffect="non-scaling-stroke"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>
        </dd>
      )}
    </div>
  );
}
