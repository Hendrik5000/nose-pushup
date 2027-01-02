# Diary and time capsule – actual visual correction

Observed from real Android/Web visual smoke #35 (run 53236209536, merged source 800a39cca119a3ea2fb92830d8ebd79b0a3c1d6c). Both unsaved form interactions were verified. The native empty multiline fields were 130dp tall while the Web screenshots visibly used a compact 48px input; native choice states and duplicated label/counter rows enlarged the sheets.

- Match Web tool-field: 48dp minimum, 14dp radius, 10dp vertical padding, a 6dp label gap. Grow boundedly with actual text content and accessibility font scale; long text stays editable without exceeding 180dp scaled.
- Match Web mood buttons: 60dp, 20dp rounding, selected tinted fill and outline, exactly existing semantic emoji strings and accessible mood labels. Cross-platform emoji font rendering is still different. Empty unsaved mood can be toggled back; keep the discard action for actual text, stored entries, or expired day drafts. Explicitly retain the missing photos / Health / Web sync disclosure.
- Match Web capsule choice fill and natural content sizing; label group remains accessible. Compact blank date with date-format hint, no false Android system calendar picker. Show date-refresh only when necessary; keep all existing opening, deletion, undo and changed-day guards. Character counts appear near the input limit rather than on blank drafts.
- Travel and Sharebox use their actual Web Studio full-screen form shell, not a narrow bottom sheet.
- Synthetic isolated native JSX checks for 320/390/768dp, both themes, large font, bounded content size, states, date-opening and no data loss passed. Existing storage semantics unchanged; full CI and subsequent real screenshot comparison required. Not a 1:1 claim.
