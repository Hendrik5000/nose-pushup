# Native Spiel des Tages and Tagesduell

All seven Web daily minigames are implemented as real native interactions: Blitzstart, Punktlandung, Lichterkette, Kopfrechnen, Wie geht es weiter?, Farbtupfer, Wissen. Same Web seeded question data, date rotation, scoring and four duel rounds (quiz, reaction, logic, timing). Game timing comes from a monotonic clock, real display/inputs, cancellation on close/background or owner revocation, no scoring after deadline, explicit retry only for a locally failed save. Today's game keeps the best result; one completed solo duel per date. Encrypted local owner-only bounded store, no silent removal of accepted data.

Partial parity: friend-result codes, friend rankings, Web sync, actual timed/motion/physical-device/screenshots and Android accessibility of visual-only games still need acceptance. No XP, competition rewards, network, new permissions or changes to existing scoring.
