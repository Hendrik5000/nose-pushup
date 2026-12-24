import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer group/switch inline-flex size-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent! p-0 shadow-none! outline-none",
      "disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
    ref={ref}
  >
    <span
      className={cn(
        "pointer-events-none flex h-[26px] w-full items-center rounded-full border border-[light-dark(#737373,#999)] bg-[light-dark(#fff,#000)] px-[3px]",
        "group-data-[state=checked]/switch:border-transparent group-data-[state=checked]/switch:bg-[light-dark(#000,#fff)]",
        "group-focus-visible/switch:outline-2 group-focus-visible/switch:outline-offset-2 group-focus-visible/switch:outline-[light-dark(#000,#fff)]",
        "motion-safe:transition-colors motion-safe:duration-150",
      )}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          "block size-[18px] rounded-full bg-[light-dark(#525252,#ccc)]",
          "data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-[light-dark(#fff,#000)]",
          "motion-safe:transition-[translate,background-color] motion-safe:duration-150",
        )}
      />
    </span>
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
