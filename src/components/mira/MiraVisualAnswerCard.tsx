import { useId, useState } from "react";
import {
  validateMiraVisualAnswer,
  type MiraVisualAnswer,
  type MiraVisualBarChart,
  type MiraVisualList,
  type MiraVisualTranslatePair,
  type MiraVisualDonut,
  type MiraVisualComparison,
  type MiraVisualSteps,
} from "@/lib/mira-visual-answer";

type MiraVisualAnswerCardProps = { visual: unknown };

/** Renders only the fixed visual types after validating stored or provider data. */
export function MiraVisualAnswerCard({ visual }: MiraVisualAnswerCardProps) {
  const answer = validateMiraVisualAnswer(visual);
  if (!answer) return null;
  const heading = answer.type === "translatePair" ? "" : answer.title;

  return (
    <section
      className="mt-3 w-full min-w-0 overflow-hidden rounded-3xl bg-card p-4 text-foreground sm:p-5"
      aria-label={heading ? "Visualisierte Antwort: " + heading : "Visualisierte Antwort"}
    >
      {heading && <h3 className="text-sm font-semibold">{heading}</h3>}
      {answer.type === "metricGrid" && <MetricGrid visual={answer} />}
      {answer.type === "barChart" && <BarChart visual={answer} />}
      {answer.type === "translatePair" && <TranslatePair visual={answer} />}
      {answer.type === "list" && <ListCard visual={answer} />}
      {answer.type === "donutChart" && <DonutChart visual={answer} />}
      {answer.type === "comparisonTable" && <ComparisonTable visual={answer} />}
      {answer.type === "steps" && <StepsCard visual={answer} />}
      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        Nur eine Darstellung der Antwort – keine Live-Abfrage.
      </p>
    </section>
  );
}

function MetricGrid({ visual }: { visual: Extract<MiraVisualAnswer, { type: "metricGrid" }> }) {
  return (
    <dl className="mt-3 grid min-w-0 grid-cols-2 gap-2">
      {visual.items.map((item, index) => (
        <div key={`${item.label}-${index}`} className="min-w-0 rounded-2xl bg-background p-3">
          <dt className="break-words text-[11px] text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 break-words text-base font-semibold">{item.value}</dd>
          {item.detail && (
            <dd className="mt-1 break-words text-[10px] text-muted-foreground">{item.detail}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

function BarChart({ visual }: { visual: MiraVisualBarChart }) {
  const maxValue = Math.max(...visual.items.map((item) => item.value));
  return (
    <ul className="mt-3 grid min-w-0 gap-3" aria-label="Vergleichswerte">
      {visual.items.map((item, index) => {
        const width = Math.max(0, Math.min(100, (item.value / maxValue) * 100));
        return (
          <li key={`${item.label}-${index}`} className="grid min-w-0 gap-1">
            <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
              <span className="break-words">{item.label}</span>
              <span className="shrink-0 font-semibold">
                {item.value.toLocaleString("de-DE", { maximumFractionDigits: 2 })}
                {visual.unit ? ` ${visual.unit}` : ""}
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`${item.label}: ${item.value.toLocaleString("de-DE")}${visual.unit ? ` ${visual.unit}` : ""}`}
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${width}%` }}
                aria-hidden="true"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ListCard({ visual }: { visual: MiraVisualList }) {
  const first = visual.items.slice(0, 4);
  const rest = visual.items.slice(4);
  const [expanded, setExpanded] = useState(false);
  const additionalId = useId();
  const itemView = (item: MiraVisualList["items"][number], index: number) => (
    <li key={`${item.label}-${index}`} className="min-w-0 rounded-2xl bg-background p-3">
      <p className="break-words text-sm font-medium">{item.label}</p>
      {item.detail && (
        <p className="mt-1 break-words text-xs text-muted-foreground">{item.detail}</p>
      )}
    </li>
  );
  return (
    <>
      <ul className="mt-3 grid min-w-0 gap-2" aria-label="Aufzählung">
        {first.map(itemView)}
      </ul>
      {rest.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={additionalId}
            onClick={() => setExpanded((value) => !value)}
            className="min-h-11 w-full rounded-2xl bg-background px-3 py-3 text-left text-sm font-medium"
          >
            {expanded ? "Weniger anzeigen" : `Weitere ${rest.length} anzeigen`}
          </button>
          <div id={additionalId} hidden={!expanded}>
            <ul className="mt-2 grid min-w-0 gap-2" aria-label="Weitere Einträge">
              {rest.map(itemView)}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

function TranslatePair({ visual }: { visual: MiraVisualTranslatePair }) {
  return (
    <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
      <div className="min-w-0 rounded-2xl bg-background p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
          Original · {visual.sourceLanguage}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{visual.original}</p>
      </div>
      <div className="min-w-0 rounded-2xl bg-background p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
          Übersetzung · {visual.targetLanguage}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{visual.translation}</p>
      </div>
    </div>
  );
}

const DONUT_SHADES = ["#f5f5f5", "#a3a3a3", "#737373", "#d4d4d4", "#525252", "#bdbdbd"];

function DonutChart({ visual }: { visual: MiraVisualDonut }) {
  let total = 0;
  const segments = visual.items.map((item, index) => {
    const start = total;
    total += item.value;
    return `${DONUT_SHADES[index]} ${start}% ${Math.min(100, total)}%`;
  });
  return (
    <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-[minmax(0,160px)_minmax(0,1fr)] sm:items-center">
      <div
        aria-hidden="true"
        className="relative mx-auto flex aspect-square w-full max-w-[160px] items-center justify-center rounded-full"
        style={{ background: `conic-gradient(${segments.join(",")})` }}
      >
        <div className="flex aspect-square w-[68%] items-center justify-center rounded-full bg-card text-xl font-semibold">
          100%
        </div>
      </div>
      <ul className="min-w-0 space-y-3" aria-label="Prozentanteile">
        {visual.items.map((item, index) => (
          <li key={item.label} className="flex min-w-0 items-center gap-2 text-sm">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: DONUT_SHADES[index] }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 break-words">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {item.value.toLocaleString("de-DE")} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ComparisonTable({ visual }: { visual: MiraVisualComparison }) {
  return (
    <div className="mt-3 min-w-0">
      <div className="space-y-2 sm:hidden" aria-label={visual.title}>
        {visual.rows.map((row, index) => (
          <section
            key={index}
            className="min-w-0 rounded-2xl bg-background p-3"
            aria-label={row.label}
          >
            <h4 className="break-words text-sm font-medium">{row.label}</h4>
            <dl className="mt-2 space-y-2">
              {row.values.map((cell, cellIndex) => (
                <div
                  key={cellIndex}
                  className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 text-xs"
                >
                  <dt className="break-words text-muted-foreground [overflow-wrap:anywhere]">
                    {visual.columns[cellIndex]}
                  </dt>
                  <dd className="break-words font-medium [overflow-wrap:anywhere]">{cell}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="hidden sm:block">
        <table
          className="w-full table-fixed border-separate border-spacing-y-1 text-left text-xs"
          aria-label={visual.title}
        >
          <thead>
            <tr>
              <th scope="col" className="p-1 text-muted-foreground">
                Merkmal
              </th>
              {visual.columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className="break-words p-1 font-semibold [overflow-wrap:anywhere]"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row, index) => (
              <tr key={index} className="align-top">
                <th
                  scope="row"
                  className="break-words rounded-l-lg bg-background p-1.5 font-medium [overflow-wrap:anywhere]"
                >
                  {row.label}
                </th>
                {row.values.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="break-words bg-background p-1.5 text-muted-foreground last:rounded-r-lg [overflow-wrap:anywhere]"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StepsCard({ visual }: { visual: MiraVisualSteps }) {
  return (
    <ol className="mt-3 space-y-3" aria-label="Schritte">
      {visual.items.map((item, index) => (
        <li key={index} className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-xs font-semibold"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <p className="break-words text-sm font-medium">{item.label}</p>
            {item.detail && (
              <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                {item.detail}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
