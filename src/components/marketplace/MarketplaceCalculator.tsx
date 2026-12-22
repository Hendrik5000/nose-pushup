import { useState } from "react";
import type { MarketplaceCalculatorBlock } from "@/lib/marketplace-authoring";
import { calculateMarketplaceResult, parseCalculatorNumber } from "@/lib/marketplace-calculator";
export function MarketplaceCalculator({ block }: { block: MarketplaceCalculatorBlock }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const numbers = Object.fromEntries(
    block.inputs.map((input) => [input.id, parseCalculatorNumber(values[input.id] ?? "")]),
  );
  const allFilled = block.inputs.every((input) => numbers[input.id] !== null);
  return (
    <section aria-label={block.title} className="min-w-0 w-full rounded-3xl bg-card p-4 sm:p-5">
      <h3 className="text-lg font-semibold">{block.title}</h3>
      <p className="text-sm break-words text-muted-foreground">{block.instructions}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {block.inputs.map((input) => (
          <label key={input.id} className="min-w-0 space-y-1">
            <span className="text-sm font-medium">{input.label}</span>
            <div className="flex items-center rounded-xl bg-background px-3 min-h-12 gap-2">
              <input
                type="text"
                inputMode="decimal"
                maxLength={24}
                className="min-w-0 flex-1 bg-transparent py-3 outline-none focus-visible:ring-2 focus-visible:ring-foreground rounded-md"
                value={values[input.id] ?? ""}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, [input.id]: event.target.value }))
                }
                aria-invalid={Boolean(values[input.id]?.trim()) && numbers[input.id] === null}
                placeholder="0"
              />
              <span className="text-sm text-muted-foreground">{input.unit}</span>
            </div>
            {values[input.id]?.trim() && numbers[input.id] === null && (
              <span className="block text-xs text-muted-foreground">
                Bitte gültige Zahl eingeben.
              </span>
            )}
          </label>
        ))}
      </div>
      <div aria-live="polite" className="mt-4 space-y-2">
        {block.results.map((result, index) => {
          const value = calculateMarketplaceResult(result.expression, numbers);
          return (
            <div key={index} className="rounded-2xl bg-background p-4">
              <p className="text-xs text-muted-foreground break-words">{result.label}</p>
              <p className="mt-1 break-words text-2xl font-semibold tabular-nums">
                {value === null
                  ? "–"
                  : new Intl.NumberFormat("de-DE", {
                      maximumFractionDigits: result.decimals,
                    }).format(value)}
                {value !== null && result.unit ? " " + result.unit : ""}
              </p>
              {value === null && allFilled && (
                <p className="text-xs text-muted-foreground">
                  Mit diesen Werten nicht berechenbar.
                </p>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="mt-3 min-h-11 rounded-full bg-secondary px-4 font-medium"
        onClick={() => setValues({})}
      >
        Zurücksetzen
      </button>
    </section>
  );
}
