/** Kurze Antworten für den Alo-Browser über einen offenen Dienst ohne Schlüssel. */
function contentOf(raw: string): string {
  const text = raw.trim();
  if (text.length <= 2 || /^<!doctype|^<html/i.test(text)) return "";
  if (!text.startsWith("{")) return text;
  try {
    const json = JSON.parse(text);
    return String(
      json.choices?.[0]?.message?.content ||
        json.message?.content ||
        json.content ||
        json.response ||
        json.text ||
        "",
    ).trim();
  } catch {
    return "";
  }
}

/** Die Antwort, oder `null`, wenn der Dienst nicht geantwortet hat. */
export async function browserAnswer(
  systemPrompt: string,
  userPrompt: string,
): Promise<string | null> {
  // Zuerst als einfache Abfrage: Sie braucht keine Vorabprüfung durch den Browser.
  try {
    const combined = `${systemPrompt}\n\n${userPrompt}`.slice(0, 1800);
    const quick = await fetch(
      `https://text.pollinations.ai/${encodeURIComponent(combined)}?model=openai&seed=${Date.now() % 10000}`,
    );
    const answer = quick.ok ? contentOf(await quick.text()) : "";
    if (answer) return answer;
  } catch {
    /* weiter zum nächsten Versuch */
  }
  try {
    const full = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt.slice(0, 4000) },
        ],
      }),
    });
    const answer = full.ok ? contentOf(await full.text()) : "";
    if (answer) return answer;
  } catch {
    /* keine Antwort */
  }
  return null;
}

/** Auszüge aus dem Seitentext, wenn Mira nicht antwortet. Leer, wenn die Seite nichts hergibt. */
export function browserPageExtract(pageText: string): string {
  return pageText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 45 && !line.startsWith("http") && !line.startsWith("!["))
    .slice(0, 5)
    .map((line) => `• ${line.slice(0, 220)}`)
    .join("\n\n");
}
