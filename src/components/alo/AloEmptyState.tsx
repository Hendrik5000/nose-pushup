/**
 * Alo 1.241: Ehrlicher, wiederverwendbarer Leerzustand im Alo-Stil.
 * Keine erfundenen Inhalte - Icon, Titel, Hinweis und optional eine Aktion.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type AloEmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  action?: ReactNode;
};

export function AloEmptyState({ icon: Icon, title, hint, action }: AloEmptyStateProps) {
  return (
    <div
      data-alo-empty-state="true"
      className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border/70 bg-card/30 px-4 py-6 text-center"
    >
      {Icon && <Icon aria-hidden="true" className="h-5 w-5 text-muted-foreground" />}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {hint && <p className="max-w-[36ch] text-xs text-muted-foreground">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
