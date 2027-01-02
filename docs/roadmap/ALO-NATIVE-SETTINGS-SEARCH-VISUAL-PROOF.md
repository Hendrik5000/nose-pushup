# Actual visual proof for native app settings search

The opt-in same-source Android/Web comparison captures one additional pair after entering the public query "Gemini API" into the actual settings search field. The isolated emulator requires a unique enabled real edit field with the exact query and a unique enabled Mira settings result, both visibly accessible at 390 × 800; the Web fixture checks the unique actual link and both elements in the viewport. The query is cleared on both surfaces. No account data, provider calls, key input, or settings writes occur.

The screenshot and structured evidence are required before comparison can pass. Synthetic negative guards reject a missing/disabled/clipped result, incorrect input, missing fixture flag or changed source/image hashes. The 22 synthetic guard tests pass; the actual opt-in emulator/Web run remains separate.
