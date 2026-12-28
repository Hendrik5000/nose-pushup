import { getMarketplaceAuthorAction } from "@/lib/marketplace";
import { inspectMazeRows } from "./marketplace-maze";

/**
 * Mira writes app drafts by hand, and small slips are normal: a question too many, a text a few
 * letters too long, a wall across the maze. This puts such slips right so the whole idea is not
 * thrown away. It never decides what is allowed: the strict check in marketplace-authoring runs
 * on the result, and unknown fields, unknown blocks and unsafe content still fail there.
 */
type Loose = Record<string, unknown>;

/** Extra notes models like to attach. They promise nothing, so they can go; other fields cannot. */
const NOTES = new Set([
  "id",
  "version",
  "lang",
  "language",
  "locale",
  "author",
  "category",
  "tags",
  "emoji",
  "color",
  "subtitle",
  "note",
  "notes",
  "difficulty",
  "createdAt",
]);
const FIELD_NOTES = new Set([...NOTES, "name", "required", "min", "max", "step", "default"]);
const GAME_BLOCKS = new Set(["memory-game", "reflex-game", "maze-game", "connect-game"]);
const USEFUL_BLOCKS = new Set([...GAME_BLOCKS, "calculator", "timer", "entry-log", "checklist"]);
const THEMES = ["ocean", "space", "forest", "sunset", "mono"];

const isRecord = (value: unknown): value is Loose =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function without(value: Loose, notes: ReadonlySet<string>, keep: readonly string[] = []): Loose {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, entry]) => entry !== undefined && (!notes.has(key) || keep.includes(key)),
    ),
  );
}

/** One line of plain text: no line breaks or invisible characters, and signs instead of markup. */
export function plainMiraLine(value: string): string {
  let line = Array.from(value.normalize("NFC"), (character) => {
    const code = character.codePointAt(0) ?? 0;
    const invisible =
      code <= 0x1f ||
      (code >= 0x7f && code <= 0x9f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069);
    return invisible ? " " : character;
  }).join("");
  line = line.replace(/\bhttps?:\/\/(?=\S)/gi, "");
  // "3 < 5" belongs in a maths quiz. Anything that looks like a tag stays and gets refused.
  if (!/<\s*[a-z/!?]/i.test(line)) line = line.replace(/</g, "‹").replace(/>/g, "›");
  return line.replace(/\s+/g, " ").trim();
}

function text(value: unknown, limit: number, fallback?: string): unknown {
  const given = typeof value === "number" ? String(value) : value;
  if (typeof given !== "string" || !given.trim()) return fallback ?? value;
  const line = plainMiraLine(given);
  if (line.length <= limit) return line;
  let short = "";
  for (const character of line) {
    if (short.length + character.length > limit - 1) break;
    short += character;
  }
  const lastSpace = short.lastIndexOf(" ");
  return `${(lastSpace > limit * 0.6 ? short.slice(0, lastSpace) : short).trimEnd()}…`;
}

function whole(value: unknown, low: number, high: number, fallback?: number): unknown {
  const number = typeof value === "string" ? Number(value) : (value ?? fallback);
  if (typeof number !== "number" || !Number.isFinite(number)) return value;
  return Math.min(high, Math.max(low, Math.round(number)));
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

const lower = (value: unknown) => String(value).toLocaleLowerCase("de-DE");

/** A question without a clear right answer is left out; a wrong guess would be worse. */
function tidyQuestion(value: unknown): Loose | null {
  if (!isRecord(value)) return null;
  const { question, options, answers, answer, correctAnswer, ...rest } = value;
  const given = rest.choices ?? options ?? answers;
  if (!Array.isArray(given)) return null;
  let choices = given.map((choice) =>
    text(isRecord(choice) ? (choice.text ?? choice.label) : choice, 80),
  );
  if (choices.some((choice) => typeof choice !== "string")) return null;
  const solution = rest.correctIndex ?? correctAnswer ?? answer;
  let correctIndex =
    typeof solution === "string" && !/^\d+$/.test(solution.trim())
      ? choices.findIndex((choice) => lower(choice) === lower(text(solution, 80)))
      : Number(solution ?? NaN);
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= choices.length)
    return null;
  if (choices.length > 4) {
    choices =
      correctIndex < 4 ? choices.slice(0, 4) : [...choices.slice(0, 3), choices[correctIndex]];
    correctIndex = Math.min(correctIndex, 3);
  }
  if (choices.length < 2 || new Set(choices.map(lower)).size !== choices.length) return null;
  const { explanation, ...known } = without(rest, NOTES);
  const prompt = text(rest.prompt ?? question, 180);
  if (typeof prompt !== "string") return null;
  return {
    ...known,
    prompt,
    choices,
    correctIndex,
    ...(typeof explanation === "string" && explanation.trim()
      ? { explanation: text(explanation, 180) }
      : {}),
  };
}

function tidyQuiz(value: unknown, name: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.questions)) return value;
  return {
    ...without(value, new Set([...NOTES, "theme"])),
    type:
      value.type === undefined || /^quiz(?:-game)?$/i.test(String(value.type))
        ? "quiz"
        : value.type,
    title: text(value.title, 72, typeof name === "string" ? (text(name, 72) as string) : "Quiz"),
    instructions: text(value.instructions, 240, "Wähle jeweils die richtige Antwort."),
    questions: value.questions.flatMap((question) => tidyQuestion(question) ?? []).slice(0, 12),
    completionMessage: text(value.completionMessage, 180, "Geschafft! Spiel gleich noch einmal."),
  };
}

type Cell = readonly [row: number, column: number];

/** Makes a drawn map playable: even rows, one start, one goal, and a way to everything. */
export function tidyMazeRows(value: unknown): unknown {
  if (!Array.isArray(value) || value.some((row) => typeof row !== "string")) return value;
  const drawn = (value as string[]).filter((row) => row.trim()).slice(0, 11);
  const width = Math.min(11, Math.max(0, ...drawn.map((row) => row.trimEnd().length)));
  if (drawn.length < 4 || width < 4) return value;
  const map = drawn.map((row) =>
    Array.from({ length: width }, (_, column) => {
      const cell = (row[column] ?? "#").toUpperCase();
      return cell === " " ? "." : "#.SGC".includes(cell) ? cell : "#";
    }),
  );
  const cells = map.flatMap((row, r) => row.map((_, c): Cell => [r, c]));
  const at = ([r, c]: Cell) => map[r][c];
  const only = (mark: string, spare: readonly Cell[]) => {
    const found = cells.filter((cell) => at(cell) === mark);
    found.slice(1).forEach(([r, c]) => (map[r][c] = "."));
    if (found.length) return found[0];
    const place = spare.find((cell) => at(cell) === ".");
    if (place) map[place[0]][place[1]] = mark;
    return place;
  };
  const start = only("S", cells);
  const goal = only("G", [...cells].reverse());
  if (!start || !goal) return value;
  cells
    .filter((cell) => at(cell) === "C")
    .slice(12)
    .forEach(([r, c]) => (map[r][c] = "."));

  /** The way that breaks the fewest walls. Nobody can walk through the goal to get on. */
  const open = (target: Cell) => {
    const id = ([r, c]: Cell) => r * width + c;
    const walls = new Map([[id(start), 0]]);
    const from = new Map<number, Cell>();
    const waiting: Cell[] = [start];
    while (waiting.length) {
      waiting.sort((a, b) => walls.get(id(a))! - walls.get(id(b))!);
      const here = waiting.shift()!;
      if (id(here) === id(goal)) continue;
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const next: Cell = [here[0] + dr, here[1] + dc];
        if (map[next[0]]?.[next[1]] === undefined) continue;
        const cost = walls.get(id(here))! + (at(next) === "#" ? 1 : 0);
        if (cost >= (walls.get(id(next)) ?? Infinity)) continue;
        walls.set(id(next), cost);
        from.set(id(next), here);
        waiting.push(next);
      }
    }
    for (let step: Cell | undefined = target; step; step = from.get(id(step)))
      if (at(step) === "#") map[step[0]][step[1]] = ".";
  };
  cells.filter((cell) => at(cell) === "C").forEach(open);
  open(goal);
  const rows = map.map((row) => row.join(""));
  try {
    inspectMazeRows(rows);
    return rows;
  } catch {
    return value;
  }
}

function tidyGameBlock(block: Loose): Loose {
  const known = without(block, NOTES);
  const common = {
    ...known,
    title: text(block.title, 72, "Spiel"),
    instructions: text(block.instructions, 240, "Tippe zum Spielen."),
    theme: THEMES.includes(String(block.theme)) ? block.theme : "ocean",
  };
  if (block.type === "memory-game" && Array.isArray(block.pairs)) {
    const seen = new Set<string>();
    const pairs = block.pairs
      .map((pair) => text(Array.isArray(pair) ? pair[0] : pair, 24))
      .filter((pair) => {
        if (typeof pair !== "string") return true;
        const isNew = !seen.has(lower(pair));
        seen.add(lower(pair));
        return isNew;
      });
    return { ...common, pairs: pairs.slice(0, 8) };
  }
  if (block.type === "reflex-game")
    return {
      ...common,
      target: text(block.target, 20, "Stern"),
      seconds: whole(block.seconds, 10, 60, 30),
      size: whole(block.size, 3, 4, 3),
    };
  if (block.type === "connect-game")
    return {
      ...common,
      players: Array.isArray(block.players)
        ? block.players.map((player) => text(player, 24))
        : ["Spieler 1", "Spieler 2"],
      rows: whole(block.rows, 4, 7, 6),
      columns: whole(block.columns, 4, 7, 7),
      target: whole(block.target, 3, 4, 4),
    };
  if (block.type === "maze-game" && Array.isArray(block.levels))
    return {
      ...common,
      collectible: text(block.collectible, 20, "Kristalle"),
      levels: block.levels.slice(0, 3).map((level, index) =>
        isRecord(level)
          ? {
              ...without(level, new Set([...NOTES, "theme"])),
              name: text(level.name, 40, `Level ${index + 1}`),
              rows: tidyMazeRows(level.rows),
            }
          : level,
      ),
    };
  return common;
}

function tidyEntryField(field: unknown): unknown {
  if (!isRecord(field)) return field;
  const type =
    { string: "text", textarea: "text", integer: "number" }[String(field.type)] ?? field.type;
  const { unit, placeholder, label, ...rest } = without(field, FIELD_NOTES);
  return {
    ...rest,
    type,
    label: text(label ?? field.name, 48),
    ...(type === "number" && typeof unit === "string" && unit.trim()
      ? { unit: text(unit, 12) }
      : {}),
    ...(type === "text" && typeof placeholder === "string" && placeholder.trim()
      ? { placeholder: text(placeholder, 60) }
      : {}),
  };
}

function tidyBlock(block: unknown, name: unknown): unknown[] {
  if (!isRecord(block) || typeof block.type !== "string") return [block];
  const known = without(block, NOTES);
  const title = (fallback: string) =>
    text(block.title, 72, typeof name === "string" ? (text(name, 72) as string) : fallback);
  if (GAME_BLOCKS.has(block.type)) return [tidyGameBlock(block)];
  switch (block.type) {
    case "heading":
      return [{ ...known, text: text(block.text, 72) }];
    case "paragraph":
      return [{ ...known, text: text(block.text, 500) }];
    case "list":
    case "checklist": {
      if (!Array.isArray(block.items)) return [known];
      const items = block.items.map((item) => text(isRecord(item) ? item.text : item, 160));
      const heading = block.type === "checklist" ? { title: title("Checkliste") } : {};
      return chunks(items, 8).map((part) => ({ ...known, ...heading, items: part }));
    }
    case "stats":
      if (!Array.isArray(block.items)) return [known];
      return chunks(block.items, 8).map((part) => ({
        ...known,
        items: part.map((item) =>
          isRecord(item)
            ? { ...without(item, NOTES), label: text(item.label, 48), value: text(item.value, 40) }
            : item,
        ),
      }));
    case "timer":
      return [{ ...known, title: title("Timer"), seconds: whole(block.seconds, 5, 7200) }];
    case "entry-log":
      return [
        {
          ...known,
          title: title("Einträge"),
          submitLabel: text(block.submitLabel, 32, "Eintrag speichern"),
          fields: Array.isArray(block.fields)
            ? block.fields.slice(0, 5).map(tidyEntryField)
            : block.fields,
        },
      ];
    case "calculator": {
      const part = (item: unknown, keep: readonly string[]) =>
        isRecord(item)
          ? {
              ...without(item, FIELD_NOTES, keep),
              label: text(item.label, 48),
              unit: typeof item.unit === "string" && item.unit.trim() ? text(item.unit, 12) : "",
            }
          : item;
      return [
        {
          ...known,
          title: title("Rechner"),
          instructions: text(block.instructions, 240, "Trage deine Werte ein."),
          inputs: Array.isArray(block.inputs)
            ? block.inputs.map((item) => part(item, ["id"]))
            : block.inputs,
          results: Array.isArray(block.results)
            ? block.results.map((item) => part(item, []))
            : block.results,
        },
      ];
    }
    case "divider":
      return [known];
    case "action":
      return [{ ...known, label: text(block.label, 40) }];
    default:
      return [block];
  }
}

export function tidyMiraManifest(value: unknown): unknown {
  if (!isRecord(value)) return value;
  const asked = Number(value.schemaVersion ?? 3);
  if (![1, 2, 3, 4].includes(asked)) return value;
  const written = value.blocks === undefined && value.game ? [] : value.blocks;
  if (!Array.isArray(written)) return value;

  // The other games are blocks, so the quiz often lands between them as well.
  const isQuiz = (block: unknown) =>
    isRecord(block) &&
    /^quiz(?:-game)?$/i.test(String(block.type)) &&
    Array.isArray(block.questions);
  const game = tidyQuiz(value.game ?? written.find(isQuiz) ?? undefined, value.name);
  let blocks = written
    .filter((block) => !isQuiz(block))
    .flatMap((block) => tidyBlock(block, value.name));

  const isAction = (block: unknown): block is Loose => isRecord(block) && block.type === "action";
  const useful =
    game !== undefined ||
    blocks.some((block) => isRecord(block) && USEFUL_BLOCKS.has(String(block.type)));
  const seen = new Set<unknown>();
  blocks = blocks.filter((block) => {
    if (!isAction(block)) return true;
    const registered =
      typeof block.actionId === "string" && Boolean(getMarketplaceAuthorAction(block.actionId));
    // An app that only consists of an invented button has no function left and is refused later.
    if (!registered) return !useful;
    if (seen.has(block.actionId) || seen.size >= 4) return false;
    seen.add(block.actionId);
    return true;
  });
  if (blocks.length > 12)
    blocks = blocks.filter((block) => !isRecord(block) || block.type !== "divider");

  const has = (types: ReadonlySet<string>) =>
    blocks.some((block) => isRecord(block) && types.has(String(block.type)));
  const extended = has(new Set([...GAME_BLOCKS, "calculator", "timer"]));
  const schemaVersion = has(new Set(["entry-log"]))
    ? 4
    : asked === 2 && game !== undefined && !extended
      ? 2
      : asked === 1 && game === undefined && !extended && seen.size > 0
        ? 1
        : asked === 4
          ? 4
          : 3;

  const known = without(value, new Set([...NOTES, "theme", "game"]));
  return {
    ...known,
    schemaVersion,
    name: text(value.name ?? (isRecord(game) ? game.title : undefined), 48),
    description: text(value.description, 180, "Von Mira nach deiner Idee gebaut."),
    icon: value.icon ?? (game === undefined ? "hub" : "game"),
    blocks,
    ...(game === undefined ? {} : { game }),
  };
}
