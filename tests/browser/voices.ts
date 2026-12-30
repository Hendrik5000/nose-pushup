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
  /** In which voice and how fast. */
  sound: { voice: string; rate: number }[];
};

type Voice = { name: string; lang?: string; localService?: boolean };

/** A browser that understands what the test says, and a voice that speaks as far as it is told. */
export async function giveVoices(page: Page, named: Voice[] = []) {
  await page.addInitScript((named) => {
    const stage: Stage = { spoken: [], sound: [] };
    const voices = named.map((voice) => ({
      lang: "de-DE",
      localService: true,
      voiceURI: voice.name,
      ...voice,
    }));
    let current: SpeechSynthesisUtterance | null = null;
    class Utterance {
      constructor(public text: string) {}
    }
    Object.assign(window, { SpeechSynthesisUtterance: Utterance });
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
        getVoices: () => voices,
        cancel: () => {},
        resume: () => {},
        speak: (words: SpeechSynthesisUtterance) => {
          stage.spoken.push(words.text);
          stage.sound.push({ voice: words.voice?.name ?? "", rate: words.rate });
          words.onstart?.(new Event("start") as SpeechSynthesisEvent);
          current = words;
          const next = () => {
            const over = current;
            current = null;
            over?.onend?.(new Event("end") as SpeechSynthesisEvent);
          };
          // Mira speaks breath by breath: a word further on is reached through all before it.
          stage.reach = (word) => {
            while (current && !current.text.includes(word)) next();
            current?.onboundary?.(
              Object.assign(new Event("boundary"), {
                name: "word",
                charIndex: current.text.indexOf(word),
              }) as unknown as SpeechSynthesisEvent,
            );
          };
          stage.finish = () => {
            while (current) next();
          };
        },
      }),
    });
  }, named);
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
    sound: () => page.evaluate(() => (window as unknown as { stage: Stage }).stage.sound),
  };
}
