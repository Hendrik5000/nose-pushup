import { memo, type ReactNode } from "react";

/**
 * Draws its content again only when one of the listed values changes. The page also holds the
 * text field, so without this every keystroke would draw a whole long conversation once more.
 */
export const MiraStable = memo(
  function MiraStable({ children }: { on: readonly unknown[]; children: () => ReactNode }) {
    return children();
  },
  (before, now) =>
    before.on.length === now.on.length &&
    before.on.every((value, i) => Object.is(value, now.on[i])),
);
