# Alo interface

Alo uses its own identity and functionality, with a quiet Android-style app shell based on Hendrik’s mobile references. The cloud preview and the production site are different releases.

- Mira is the entry for profiles without a saved preference. Do not silently overwrite an explicit start-page choice.
- Separate chat history and account navigation on the left from the searchable app library in the rightmost dock slot. On phones the library is its own view with a compact two-column grid; the dock stays reachable.
- Use flat neutral surfaces, fine separators, consistent line icons and round controls. Keep the primary action clear. Glass is optional and should never reduce contrast.
- Keep the composer above the dock, with attachments and voice accessible rather than decorative. Opening the library must not send a chat or require credentials.
- Preserve Alo app routes, account boundaries and features. Dock pins are account-scoped on the device. Drag requires a visible, keyboard-operable alternative.
- Check every route with 320/390 px and desktop browser screenshots, light/dark mode, reduced motion, tab focus, and no content or input covered by the dock. Label browser simulation separately from device tests.

## Messages, answers and making apps

- Chats look like chats: bubbles, day marks and one quiet header. Message and room menus stay hidden until someone holds, right-clicks or focuses the item; keyboard and screen reader users always get a real button. Read marks only show what the server confirmed.
- Mira's answers are plain text on the page, not a card. An answer appears in calm steps while it is being shown, and “Mira denkt nach” only names work that is really happening.
- The Playground (`/ai#playground`) is the one place to make an app: idea, building, result. The wireframe shows the parts the idea asks for, the three steps are the real ones, and there is never a made-up percentage. Installing always asks first.
- Pages change without reloading the app. The dock keeps its place, its marker moves at once, and the page blends in under 250 ms.
- All movement sits behind `prefers-reduced-motion` and Alo's own switch (`html[data-alo-motion="reduced"]`). Endless movement is only allowed while something is really being worked on.
- Colour and life: each area turns the chosen palette to its own colour, every touch answers with light and a short tick, and a real success throws sparks. All three have one shared source (`src/lib/alo-alive.ts`, `src/alo-alive.css`).
