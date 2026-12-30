import type { Page } from "@playwright/test";

type Stage = {
  /** The browser understood this; `final` once the sentence is over. */
  say?: (text: string, final?: boolean) => void;
  /** The device's voice has reached this word of the answer. */
  reach?: (word: string) => void;
  /** The device's voice has finished. */
  finish?: () => void;
  /** What the device was asked to read out. */
  spoken: string[];
};

/** A browser that understands what the test says, and a voice that speaks as far as it is told. */
export async function giveVoices(page: Page) {
  await page.addInitScript(() => {
    const stage: Stage = { spoken: [] };
    Object.assign(window, { stage });
    class Recognition {
      onstart: (() => void) | null = null;
      onresult: ((event: unknown) => void) | null = null;
      onerror = null;
      onend: (() => void) | null = null;
      start() {
        this.onstart?.();
        stage.say = (transcript, isFinal = false) =>
          this.onresult?.({
            resultIndex: 0,
            results: [Object.assign([{ transcript }], { isFinal })],
          });
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Recognition, webkitSpeechRecognition: Recognition });
    Object.defineProperty(window, "speechSynthesis", {
      value: Object.assign(new EventTarget(), {
        getVoices: () => [],
        cancel: () => {},
        resume: () => {},
        speak: (words: SpeechSynthesisUtterance) => {
          stage.spoken.push(words.text);
          words.onstart?.(new Event("start") as SpeechSynthesisEvent);
          stage.reach = (word) =>
            words.onboundary?.(
              Object.assign(new Event("boundary"), {
                name: "word",
                charIndex: words.text.indexOf(word),
              }) as unknown as SpeechSynthesisEvent,
            );
          stage.finish = () => words.onend?.(new Event("end") as SpeechSynthesisEvent);
        },
      }),
    });
  });
  const act = (part: "say" | "reach" | "finish", ...values: unknown[]) =>
    page.waitForFunction(
      ([part, values]) => {
        const run = (window as unknown as { stage: Stage }).stage[part] as
          ((...values: unknown[]) => void) | undefined;
        run?.(...values);
        return Boolean(run);
      },
      [part, values] as const,
    );
  return {
    say: (text: string, final = false) => act("say", text, final),
    reach: (word: string) => act("reach", word),
    finish: () => act("finish"),
    spoken: () => page.evaluate(() => (window as unknown as { stage: Stage }).stage.spoken),
  };
}
