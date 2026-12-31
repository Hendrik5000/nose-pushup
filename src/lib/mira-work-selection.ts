/** Work modes must follow the account's normal Mira choice unless the user deliberately overrides it. */
type WorkChoice = { id: string; model: string; provider: { id: string } };

export function selectMiraWorkChoice<T extends WorkChoice>(
  choices: readonly T[],
  chosen: string,
  accountModel: string,
): T | undefined {
  // A mode-specific choice is an explicit override. Losing access never sends to a different provider.
  if (chosen) return choices.find(({ id }) => id === chosen);
  if (accountModel === "openrouter/free")
    return choices.find(({ provider }) => provider.id === "openrouter");
  if (accountModel === "gemini-4-hydrogen" || accountModel === "gemini-3.1-flash-lite")
    return choices.find(
      ({ model, provider }) => model === accountModel && provider.id === "google",
    );
  if (accountModel !== "auto" && accountModel !== "") return undefined;
  // Automatic mode prefers an enabled Gemini credential, but retains free access for accounts without one.
  return choices.find(({ provider }) => provider.id === "google") ?? choices[0];
}

export function unavailableWorkModel(model: string) {
  if (model === "gemini-4-hydrogen" || model === "gemini-3.1-flash-lite") return "Gemini";
  if (model === "openrouter/free" || model === "shared") return "OpenRouter Free";
  return "";
}
