import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { browserHost, browserReaderBlocks, type ReaderInline } from "@/lib/browser-omnibox";

/** Die Seite als ruhiger Text. Links öffnen wieder im Alo-Browser. */
export function BrowserReader({
  title,
  url,
  text,
  notice,
  onNavigate,
  onSummarize,
}: {
  title: string;
  url: string;
  text: string;
  notice: string;
  onNavigate: (url: string, newTab: boolean) => void;
  onSummarize: () => void;
}) {
  const [largeText, setLargeText] = useState(false);
  const blocks = useMemo(() => browserReaderBlocks(text), [text]);
  const inline = (parts: ReaderInline[]) =>
    parts.map((part, index) =>
      part.href ? (
        <a
          key={index}
          href={part.href}
          onClick={(event) => {
            event.preventDefault();
            onNavigate(part.href!, event.metaKey || event.ctrlKey);
          }}
        >
          {part.text}
        </a>
      ) : (
        part.text
      ),
    );

  return (
    <article className="alo-browser-reader" data-large={largeText || undefined}>
      <div className="alo-browser-reader-tools">
        <button
          type="button"
          aria-label="Größere Schrift"
          aria-pressed={largeText}
          onClick={() => setLargeText(!largeText)}
        >
          Aa
        </button>
        <button type="button" onClick={onSummarize}>
          <Sparkles aria-hidden="true" /> Zusammenfassen
        </button>
      </div>
      {notice && (
        <p role="status" className="alo-browser-note">
          {notice}
        </p>
      )}
      <p className="alo-browser-reader-host">{browserHost(url)}</p>
      <h1>{title}</h1>
      {blocks.length === 0 && (
        <p className="alo-browser-note">Für diese Seite gibt es keine Textfassung.</p>
      )}
      {blocks.map((block, index) =>
        block.kind === "list" ? (
          <ul key={index}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{inline(item)}</li>
            ))}
          </ul>
        ) : block.kind === "heading" ? (
          <h2 key={index}>{inline(block.parts)}</h2>
        ) : (
          <p key={index}>{inline(block.parts)}</p>
        ),
      )}
    </article>
  );
}
