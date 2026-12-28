import type { ComponentProps, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export type SidebarTooltipContent = string | ComponentProps<typeof TooltipContent>;

/** Name of a sidebar entry while the sidebar is collapsed to icons. Loaded on desktop only. */
export function SidebarTooltip({
  tooltip,
  hidden,
  children,
}: {
  tooltip: SidebarTooltipContent;
  hidden: boolean;
  children: ReactNode;
}) {
  const content = typeof tooltip === "string" ? { children: tooltip } : tooltip;
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="right" align="center" hidden={hidden} {...content} />
      </Tooltip>
    </TooltipProvider>
  );
}
