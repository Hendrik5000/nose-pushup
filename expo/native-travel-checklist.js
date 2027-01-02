// Match the Web Notebook checklist syntax exactly, without changing any other line.
export function travelChecklist(text) {
  if (typeof text !== "string") throw Error("Ungültige Buchungsnotiz.");
  const lines = text.split("\n").map((line) => {
    const check = /^\[[xX ]\]/.test(line);
    return {
      check,
      done: check && line[1] !== " ",
      label: check ? line.slice(3).trim() : line,
    };
  });
  const marked = lines.filter((line) => line.check);
  return {
    lines,
    total: marked.length,
    completed: marked.filter((line) => line.done).length,
  };
}
export function toggleTravelLine(text, index) {
  if (typeof text !== "string" || !Number.isInteger(index)) return null;
  const lines = text.split("\n"),
    line = lines[index];
  if (typeof line !== "string" || !/^\[[xX ]\]/.test(line)) return null;
  lines[index] = (line[1] === " " ? "[x]" : "[ ]") + line.slice(3);
  return lines.join("\n");
}
