type TutorialEntry = {
  title: string;
  description: string;
  steps: readonly { title: string }[];
};

function normalize(text: string, transliterate = false) {
  const lower = text.toLocaleLowerCase("de-DE").replace(/ß/g, "ss");
  const expanded = transliterate
    ? lower.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    : lower;
  return expanded.normalize("NFKD").replace(/\p{M}/gu, "");
}

/** Search the existing static tutorial descriptions and individual step titles, never user data. */
export function searchTutorials<T extends TutorialEntry>(tutorials: readonly T[], query: string) {
  if (query.length > 120) return [];
  const terms = query.trim().split(/\s+/).filter(Boolean);
  const variants = terms.map((term) => [normalize(term), normalize(term, true)]);
  const matches = (text: string) => {
    const haystacks = [normalize(text), normalize(text, true)];
    return variants.every((term) =>
      term.some((needle) => needle && haystacks.some((haystack) => haystack.includes(needle))),
    );
  };
  return tutorials.flatMap((tutorial) => {
    const summary = tutorial.title + " " + tutorial.description;
    if (matches(summary)) return [{ tutorial, stepTitle: null as string | null }];
    const step = tutorial.steps.find((entry) => matches(summary + " " + entry.title));
    return step ? [{ tutorial, stepTitle: step.title }] : [];
  });
}
