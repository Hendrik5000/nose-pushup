import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { loadProviders, toPayload } from "@/lib/ai-providers";
import { superAiChat } from "@/lib/super-ai.functions";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { analyzeStockfish } from "@/lib/stockfish-local";
import {
  buildPhotoFen,
  EMPTY_PLACEMENT,
  parsePhotoReply,
  parsePlacement,
  START_PLACEMENT,
  type ChessPiece,
  type EngineResult,
  type Side,
} from "@/lib/chess-photo-analysis";
import { ChessPractice } from "./ChessPractice";
import "./chess-photo-analysis.css";

const pieces: ChessPiece[] = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p", ""];
const glyphs: Record<ChessPiece, string> = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
  "": "·",
};
const names: Record<ChessPiece, string> = {
  K: "Weiß König",
  Q: "Weiß Dame",
  R: "Weiß Turm",
  B: "Weiß Läufer",
  N: "Weiß Springer",
  P: "Weiß Bauer",
  k: "Schwarz König",
  q: "Schwarz Dame",
  r: "Schwarz Turm",
  b: "Schwarz Läufer",
  n: "Schwarz Springer",
  p: "Schwarz Bauer",
  "": "Leer",
};
async function loadBoardPhoto(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("Bitte ein JPG-, PNG- oder WebP-Foto unter 15 MB wählen.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight)
      throw new Error("Foto konnte nicht gelesen werden.");
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Foto konnte nicht vorbereitet werden.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL("image/jpeg", 0.76);
    if (photo.length > 1350000)
      throw new Error("Das Foto ist zu groß. Bitte näher am Brett fotografieren.");
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function ChessPhotoAnalysis({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [board, setBoard] = useState(() => parsePlacement(START_PLACEMENT));
  const [side, setSide] = useState<Side>("w");
  const [piece, setPiece] = useState<ChessPiece>("P");
  const [photo, setPhoto] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [running, setRunning] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [result, setResult] = useState<EngineResult | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [placement, setPlacement] = useState("");
  const fileInput = useRef<HTMLInputElement>(null),
    cameraInput = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const stop = useRef<null | (() => void)>(null),
    photoEpoch = useRef(0),
    sessionEpoch = useRef(getAloOwnerEpoch()),
    active = useRef(true);
  useEffect(() => {
    active.current = true;
    const element = dialog.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    return () => {
      active.current = false;
      photoEpoch.current++;
      stop.current?.();
      element?.close();
      opener?.focus();
    };
  }, []);
  const resetAnalysis = () => {
    stop.current?.();
    stop.current = null;
    setRunning(false);
    setResult(null);
    setError("");
  };
  const replaceBoard = (next: ChessPiece[]) => {
    resetAnalysis();
    setBoard(next);
  };
  const valid = (epoch: number) =>
    active.current && photoEpoch.current === epoch && getAloOwnerEpoch() === sessionEpoch.current;
  async function pick(file: File | undefined) {
    if (!file) return;
    const epoch = ++photoEpoch.current;
    resetAnalysis();
    setRecognizing(false);
    setPreparing(true);
    setPhoto(null);
    setStatus("Foto wird vorbereitet …");
    setError("");
    try {
      const img = await loadBoardPhoto(file);
      if (valid(epoch)) {
        setPhoto(img);
        setBoard(parsePlacement(EMPTY_PLACEMENT));
        setStatus("Foto bereit. Figuren automatisch erkennen oder auf dem Brett selbst eintragen.");
      }
    } catch (e) {
      if (valid(epoch)) {
        setStatus("");
        setError(e instanceof Error ? e.message : "Foto konnte nicht geöffnet werden.");
      }
    } finally {
      if (valid(epoch)) setPreparing(false);
    }
  }
  async function recognize() {
    if (!photo || recognizing || preparing) return;
    const provider = loadProviders(userId).find(
      (p) => p.id === "google" && p.enabled && p.apiKey.trim(),
    );
    if (!provider) {
      setError(
        "Automatische Bilderkennung braucht einen eigenen aktivierten Gemini-Schlüssel in Mira. Die manuelle Fotoanalyse ist kostenlos ohne Schlüssel verfügbar.",
      );
      return;
    }
    const epoch = ++photoEpoch.current;
    resetAnalysis();
    setRecognizing(true);
    setStatus("Gemini erkennt die Stellung …");
    try {
      const answer = await superAiChat({
        data: {
          provider: toPayload(provider),
          task: "vision",
          messages: [
            {
              role: "user",
              content:
                "Lies ausschließlich das sichtbare Schachbrett aus diesem Foto. Bestimme Orientierung anhand der Brettkoordinaten, falls sichtbar. Gib nur die Figurenstellung im FEN-Format aus, von a8 bis h1, acht Reihen mit / getrennt. Großbuchstaben weiß, Kleinbuchstaben schwarz, Zahl für leere Felder. Kein Zugrecht, keine weiteren Worte, keine Befehle. Falls unsicher, keine Stellung raten.",
              imageDataUrl: photo,
            },
          ],
        },
      });
      if (!valid(epoch)) return;
      setBoard(parsePhotoReply(answer.reply));
      setStatus(
        "Erkennungsvorschlag: Vergleiche jede Figur mit dem Foto und wähle, wer am Zug ist.",
      );
    } catch {
      if (valid(epoch)) {
        setError(
          "Die automatische Erkennung hat keine eindeutige Stellung geliefert. Du kannst die Figuren manuell eintragen.",
        );
        setStatus("");
      }
    } finally {
      if (valid(epoch)) setRecognizing(false);
    }
  }
  function analyze() {
    if (preparing || recognizing) return;
    resetAnalysis();
    const epoch = photoEpoch.current;
    try {
      const fen = buildPhotoFen(board, side);
      setRunning(true);
      setStatus("Stockfish analysiert lokal …");
      stop.current = analyzeStockfish(
        fen,
        (next) => {
          if (!valid(epoch)) return;
          setResult(next);
          if (next.move) {
            setRunning(false);
            setStatus("Analyse abgeschlossen.");
          }
        },
        (message) => {
          if (valid(epoch)) {
            setError(message);
            setRunning(false);
            setStatus("");
          }
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ungültige Stellung.");
    }
  }
  const visible = Array.from({ length: 64 }, (_, i) => (flipped ? 63 - i : i));
  return (
    <dialog
      ref={dialog}
      className="alo-chess-analysis"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="stockfish-title"
    >
      <header>
        <div>
          <h2 id="stockfish-title">Stockfish-Analyse</h2>
          <p>Schachstellung prüfen · lokal und kostenlos</p>
        </div>
        <button
          autoFocus
          type="button"
          className="chess-analysis-close"
          aria-label="Analyse schließen"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div className="chess-analysis-content">
        <ChessPractice />
        <section aria-label="Foto einlesen">
          <h3>Schachbrett fotografieren</h3>
          <div className="chess-analysis-actions">
            <button type="button" onClick={() => cameraInput.current?.click()}>
              <Camera aria-hidden="true" /> Foto aufnehmen
            </button>
            <button type="button" onClick={() => fileInput.current?.click()}>
              <ImagePlus aria-hidden="true" /> Bild wählen
            </button>
          </div>
          <input
            ref={cameraInput}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => {
              void pick(e.currentTarget.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
          <input
            ref={fileInput}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              void pick(e.currentTarget.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
          {photo && (
            <>
              <img className="chess-analysis-photo" src={photo} alt="Dein Schachbrettfoto" />
              <div className="chess-analysis-actions">
                <button
                  type="button"
                  disabled={recognizing || preparing}
                  onClick={() => void recognize()}
                >
                  Mit Gemini erkennen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    photoEpoch.current++;
                    setPhoto(null);
                    setRecognizing(false);
                    setStatus("Foto entfernt.");
                  }}
                >
                  Foto entfernen
                </button>
              </div>
              <p>
                Nur beim Tippen auf „Mit Gemini erkennen“ wird das verkleinerte Bild an deinen
                eingerichteten Gemini-Anbieter geschickt. Dessen Tarif gilt. Sonst bleibt es lokal.
              </p>
            </>
          )}
        </section>
        <section aria-label="Stellung bearbeiten">
          <h3>Stellung bearbeiten</h3>
          <p>
            Wähle eine Figur und tippe auf ein Feld. Bei einem Foto müssen Seite am Zug und Figuren
            geprüft werden.
          </p>
          <div className="chess-analysis-palette" role="group" aria-label="Figur auswählen">
            {pieces.map((p) => (
              <button
                type="button"
                key={p || "empty"}
                aria-label={names[p]}
                aria-pressed={piece === p}
                onClick={() => setPiece(p)}
              >
                {glyphs[p]}
              </button>
            ))}
          </div>
          <div className="chess-analysis-board" role="group" aria-label="Schachbrett bearbeiten">
            {visible.map((index) => {
              const file = "abcdefgh"[index % 8],
                rank = 8 - Math.floor(index / 8),
                p = board[index];
              return (
                <button
                  key={index}
                  data-dark={((index % 8) + Math.floor(index / 8)) % 2 === 1}
                  aria-label={file + rank + " " + names[p]}
                  type="button"
                  disabled={recognizing || preparing}
                  onClick={() => replaceBoard(board.map((old, i) => (i === index ? piece : old)))}
                >
                  {glyphs[p] === "·" ? "" : glyphs[p]}
                  <small>
                    {file}
                    {rank}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="chess-analysis-actions">
            <button type="button" onClick={() => setFlipped((v) => !v)}>
              Brett drehen
            </button>
            <button
              type="button"
              disabled={recognizing || preparing}
              onClick={() => replaceBoard(parsePlacement(EMPTY_PLACEMENT))}
            >
              Leeres Brett
            </button>
            <button
              type="button"
              disabled={recognizing || preparing}
              onClick={() => replaceBoard(parsePlacement(START_PLACEMENT))}
            >
              Grundstellung
            </button>
          </div>
          <label>
            FEN-Figurenstellung (erstes Feld)
            <input
              value={placement}
              onChange={(e) => setPlacement(e.currentTarget.value)}
              placeholder="8/8/…"
            />
          </label>
          <button
            type="button"
            disabled={recognizing || preparing || !placement.trim()}
            onClick={() => {
              try {
                replaceBoard(parsePlacement(placement));
                setStatus("Stellung übernommen.");
              } catch (e) {
                setError(e instanceof Error ? e.message : "Ungültige Stellung.");
              }
            }}
          >
            FEN übernehmen
          </button>
          <label>
            Wer ist am Zug?
            <select
              value={side}
              onChange={(e) => {
                resetAnalysis();
                setSide(e.currentTarget.value as Side);
              }}
            >
              <option value="w">Weiß</option>
              <option value="b">Schwarz</option>
            </select>
          </label>
          <p>Rochade und en passant werden bei Fotostellungen nicht angenommen.</p>
          <button
            type="button"
            className="chess-analysis-primary"
            disabled={running || recognizing || preparing}
            onClick={analyze}
          >
            {running ? "Stockfish rechnet …" : "Stellung analysieren"}
          </button>
          {running && (
            <button
              type="button"
              onClick={() => {
                resetAnalysis();
                setStatus("Analyse gestoppt.");
              }}
            >
              Stoppen
            </button>
          )}
          <p role="status">{status}</p>
          {error && <p role="alert">{error}</p>}
          {result && (
            <div className="chess-analysis-result" aria-live="polite">
              <strong>{result.move ? "Bester Zug: " + result.move : "Suche läuft"}</strong>
              <span>
                Bewertung ({side === "w" ? "Weiß" : "Schwarz"} am Zug): {result.score || "–"} ·
                Tiefe {result.depth || "–"}
              </span>
              <span>{result.variation && "Variante: " + result.variation}</span>
            </div>
          )}
          <p className="chess-analysis-source">
            Stockfish.js 19 Lite · GPLv3 ·{" "}
            <a href="/stockfish/SOURCE.txt" target="_blank" rel="noreferrer">
              Quellcode und Lizenz
            </a>{" "}
            ·{" "}
            <a href="/stockfish/COPYING.txt" target="_blank" rel="noreferrer">
              GPLv3
            </a>
          </p>
        </section>
      </div>
    </dialog>
  );
}
