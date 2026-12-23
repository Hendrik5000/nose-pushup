import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Square, SquareCheck, WrapText } from "lucide-react";
import {
  miraCodeLanguageLabel,
  parseMiraAnswer,
  type MiraAnswerBlock,
} from "@/lib/mira-answer-markdown";

/** A display-only subset: balanced links, literal escapes and non-interactive inline emphasis. */
function readInlineLink(text: string, from: number): { href: string; end: number } | null {
  let depth = 1;
  for (let index = from; index < text.length && index - from <= 4096; index += 1) {
    const character = text[index]!;
    if (
      /\s/.test(character) ||
      character.charCodeAt(0) < 32 ||
      character.charCodeAt(0) === 127 ||
      character === "\\"
    )
      return null;
    if (character === "(") depth += 1;
    if (character === ")") {
      depth -= 1;
      if (depth === 0) return { href: text.slice(from, index), end: index + 1 };
    }
  }
  return null;
}

function allowedInlineHref(href: string): boolean {
  if (!/^https?:\/\//i.test(href)) return false;
  try {
    const url = new URL(href);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
}

function renderInline(text: string, allowLinks = true): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern =
    /\\([\\`*_[\]()])|\[([^\][\n]{1,2048})\]\(|\*\*(?!\s)((?:\\[^\n]|[^*\\\n]){1,4096}?)(?<!\s)\*\*|__(?!\s)((?:\\[^\n]|[^_\\\n]){1,4096}?)(?<!\s)__|`([^`\n]+)`|(?<!\*)\*(?![\s*])((?:\\[^\n]|[^*\\\n]){1,4096}?)(?<!\s)\*(?!\*)/g;
  const literalEscapes = (value: string) => value.replace(/\\([\\`*_[\]()])/g, "$1");
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const whole = match[0];
    const start = match.index;
    if (start > cursor) parts.push(text.slice(cursor, start));
    cursor = start + whole.length;

    if (match[1] !== undefined) {
      parts.push(match[1]);
    } else if (match[2] !== undefined) {
      const link = readInlineLink(text, cursor);
      if (!link) {
        parts.push(whole);
        continue;
      }
      cursor = link.end;
      pattern.lastIndex = cursor;
      if (allowLinks && allowedInlineHref(link.href)) {
        parts.push(
          <a
            key={`link-${start}`}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-primary underline underline-offset-2"
          >
            {renderInline(match[2], false)}
          </a>,
        );
      } else {
        parts.push(text.slice(start, cursor));
      }
    } else if (match[3] !== undefined || match[4] !== undefined) {
      parts.push(<strong key={`strong-${start}`}>{literalEscapes(match[3] ?? match[4]!)}</strong>);
    } else if (match[5] !== undefined) {
      parts.push(
        <code
          key={`inline-code-${start}`}
          className="rounded bg-secondary px-1 py-0.5 text-[0.92em]"
        >
          {match[5]}
        </code>,
      );
    } else if (match[6] !== undefined) {
      parts.push(<em key={`em-${start}`}>{literalEscapes(match[6])}</em>);
    }
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

type CodeCopyState = { text: string; status: "pending" | "copied" | "error" };

function MiraCopyExcerpt({ text, label }: { text: string; label: string }) {
  const [copyState, setCopyState] = useState<CodeCopyState | null>(null);
  const request = useRef(0);
  const status = copyState?.text === text ? copyState.status : undefined;
  async function copyExcerpt() {
    const current = ++request.current;
    setCopyState({ text, status: "pending" });
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      if (request.current === current) setCopyState({ text, status: "copied" });
    } catch {
      if (request.current === current) setCopyState({ text, status: "error" });
    }
  }
  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-label={label}
        disabled={status === "pending"}
        onClick={() => void copyExcerpt()}
        className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 disabled:opacity-60"
      >
        {status === "copied" ? (
          <Check size={15} aria-hidden="true" />
        ) : (
          <Copy size={15} aria-hidden="true" />
        )}
        <span>
          {status === "copied" ? "Kopiert" : status === "pending" ? "Kopiere…" : "Kopieren"}
        </span>
      </button>
      <p
        role="status"
        className={status === "error" ? "px-2 text-xs text-muted-foreground" : "sr-only"}
      >
        {status === "copied"
          ? "Ausschnitt kopiert."
          : status === "error"
            ? "Kopieren nicht möglich. Markiere den Ausschnitt manuell."
            : ""}
      </p>
    </div>
  );
}

function MiraAnswerQuote({ text, number }: { text: string; number: number }) {
  return (
    <div className="min-w-0">
      <blockquote className="whitespace-pre-wrap rounded-r-xl border-l-2 border-primary/60 bg-primary/5 px-3 py-2 text-muted-foreground">
        {renderInline(text)}
      </blockquote>
      <MiraCopyExcerpt text={text} label={`Zitat ${number} kopieren`} />
    </div>
  );
}

function MiraAnswerCode({
  text,
  language,
  number,
}: {
  text: string;
  language: string;
  number: number;
}) {
  const label = miraCodeLanguageLabel(language);
  const Toolbar = label ? "figcaption" : "div";
  const [wrap, setWrap] = useState(false);
  const [copyState, setCopyState] = useState<CodeCopyState | null>(null);
  const request = useRef(0);
  const status = copyState?.text === text ? copyState.status : undefined;
  async function copyCode() {
    const current = ++request.current;
    setCopyState({ text, status: "pending" });
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      if (request.current === current) setCopyState({ text, status: "copied" });
    } catch {
      if (request.current === current) setCopyState({ text, status: "error" });
    }
  }
  return (
    <figure className="min-w-0 max-w-full rounded-xl bg-secondary/70">
      <Toolbar className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 px-3">
        <span className="text-xs font-medium text-muted-foreground">{label ?? "Code"}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label={`Zeilenumbruch für Codeblock ${number}`}
            aria-pressed={wrap}
            onClick={() => setWrap((value) => !value)}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2"
          >
            <WrapText size={15} aria-hidden="true" />
            <span>{wrap ? "Umbruch an" : "Umbruch"}</span>
          </button>
          <button
            type="button"
            aria-label={`Codeblock ${number} kopieren`}
            disabled={status === "pending"}
            onClick={() => void copyCode()}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 disabled:opacity-60"
          >
            {status === "copied" ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <Copy size={15} aria-hidden="true" />
            )}
            <span>
              {status === "copied" ? "Kopiert" : status === "pending" ? "Kopiere…" : "Kopieren"}
            </span>
          </button>
        </div>
      </Toolbar>
      <pre
        tabIndex={0}
        aria-label={`Codeblock ${number}`}
        className="m-0 max-w-full overflow-x-auto px-3 pb-3 text-xs focus-visible:outline focus-visible:outline-2"
        style={{
          whiteSpace: wrap ? "pre-wrap" : "pre",
          overflowWrap: wrap ? "anywhere" : "normal",
        }}
      >
        <code>{text}</code>
      </pre>
      <p
        role="status"
        className={status === "error" ? "px-3 pb-2 text-xs text-muted-foreground" : "sr-only"}
      >
        {status === "copied"
          ? "Code kopiert."
          : status === "error"
            ? "Kopieren nicht möglich. Markiere den Code manuell."
            : ""}
      </p>
    </figure>
  );
}

function MiraAnswerTable({ block }: { block: Extract<MiraAnswerBlock, { type: "table" }> }) {
  const scroller = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [rowIndex, setRowIndex] = useState(0);
  const selectedRow = Math.min(rowIndex, Math.max(0, block.rows.length - 1));
  const rowText = block.headers
    .map(
      (header, index) =>
        `${header || `Spalte ${index + 1}`}: ${block.rows[selectedRow]?.[index] || "—"}`,
    )
    .join("\n");
  useEffect(() => {
    const node = scroller.current;
    const tableNode = table.current;
    if (!node || !tableNode) return;
    const measure = () => setOverflow(node.scrollWidth > node.clientWidth + 1);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    observer?.observe(tableNode);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  useEffect(() => {
    const node = scroller.current;
    if (node) setOverflow(node.scrollWidth > node.clientWidth + 1);
  }, [block]);
  return (
    <div className="min-w-0 max-w-full">
      <div
        ref={scroller}
        role="region"
        aria-label={overflow ? "Tabelle, horizontal verschiebbar" : "Tabelle"}
        tabIndex={overflow ? 0 : undefined}
        className="max-w-full overflow-x-auto rounded-xl border border-border focus-visible:outline focus-visible:outline-2"
      >
        <table ref={table} className="w-full border-collapse text-left text-xs">
          <thead className="bg-secondary/70">
            <tr>
              {block.headers.map((header, cellIndex) => (
                <th
                  key={cellIndex}
                  scope="col"
                  style={{ textAlign: block.alignments?.[cellIndex] ?? "left" }}
                  className="whitespace-nowrap border-b border-border px-3 py-2 font-semibold"
                >
                  {renderInline(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="even:bg-secondary/30">
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    style={{ textAlign: block.alignments?.[cellIndex] ?? "left" }}
                    aria-label={cell ? undefined : "Kein Wert angegeben"}
                    className="border-b border-border/70 px-3 py-2 align-top"
                  >
                    {cell ? renderInline(cell) : <span aria-hidden="true">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {overflow && (
        <p className="px-1 pt-1 text-xs text-muted-foreground">
          Seitlich scrollen für weitere Spalten.
        </p>
      )}
      {block.rows.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-3">Tabellenzeile kopieren</summary>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <select
              aria-label="Ausgewählte Tabellenzeile"
              value={selectedRow}
              onChange={(event) => setRowIndex(Number(event.target.value))}
              className="min-h-11 min-w-0 max-w-full rounded-xl bg-secondary px-3 text-foreground"
            >
              {block.rows.map((_, index) => (
                <option key={index} value={index}>
                  Zeile {index + 1}
                </option>
              ))}
            </select>
            <MiraCopyExcerpt
              key={selectedRow}
              text={rowText}
              label={`Tabellenzeile ${selectedRow + 1} kopieren`}
            />
          </div>
        </details>
      )}
    </div>
  );
}

export function MiraAnswerText({ text }: { text: string }) {
  const blocks = parseMiraAnswer(text);
  let codeNumber = 0;
  let quoteNumber = 0;
  return (
    <div
      className="mira-answer-content min-w-0 max-w-full space-y-2 break-words"
      style={{ overflowWrap: "anywhere" }}
    >
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          const Heading = block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";
          return (
            <Heading
              key={index}
              className={`mt-2 font-semibold tracking-tight ${block.level === 1 ? "text-base" : "text-sm"}`}
            >
              {renderInline(block.text)}
            </Heading>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p key={index} className="whitespace-pre-wrap leading-relaxed">
              {renderInline(block.text)}
            </p>
          );
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={index}
              {...(block.ordered && block.start !== undefined ? { start: block.start } : {})}
              className={`space-y-1 pl-5 ${block.ordered ? "list-decimal" : "list-disc"}`}
            >
              {block.items.map((item, itemIndex) => {
                const check = /^\[([ xX])\]\s+(.+)$/.exec(item);
                if (check && !block.ordered) {
                  const done = check[1] !== " ";
                  const Icon = done ? SquareCheck : Square;
                  return (
                    <li key={itemIndex} className="list-none pl-0.5">
                      <span className="flex items-start gap-2">
                        <Icon
                          size={16}
                          aria-hidden="true"
                          className="mt-1 shrink-0 text-muted-foreground"
                        />
                        <span className="min-w-0">
                          <span className="sr-only">{done ? "Erledigt: " : "Offen: "}</span>
                          {renderInline(check[2]!)}
                        </span>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={itemIndex} className="pl-0.5">
                    {renderInline(item)}
                  </li>
                );
              })}
            </List>
          );
        }
        if (block.type === "quote") {
          quoteNumber += 1;
          return <MiraAnswerQuote key={index} text={block.text} number={quoteNumber} />;
        }
        if (block.type === "code") {
          codeNumber += 1;
          return (
            <MiraAnswerCode
              key={index}
              text={block.text}
              language={block.language}
              number={codeNumber}
            />
          );
        }
        if (block.type === "table") {
          return <MiraAnswerTable key={index} block={block} />;
        }
        return <hr key={index} className="border-border" />;
      })}
    </div>
  );
}
