# Whiteboard: compact native editor summary matching Web

The isolated #44 390px comparison showed the card's top and width matching,
but the native title field and 3:2 canvas sat about 20dp lower than Web.
Web's `.studio-new > summary` is a full 56px row with a 26px circle,
10px gap, no extra card-top padding; fields have 6px label/input spacing.

- Model that same summary with one accessible native 56dp press target
  (not a tiny close icon). Keep the 26dp soft color icon and 10dp gap.
- Remove redundant 16dp top padding above the summary, keep the 16dp side
  and bottom card padding. Group label and 44dp-minimum input at a 6dp gap.
- Match the Web canvas's 18dp radius, retaining exact 3:2 geometry and
  original drawing data.

Actual focused source UI tests at 320/390/768 both themes pass including
the new row size/card spacing, drawing, erasing, undo, clear, collapse
and reopen of an unsaved draft, owner-scoped save, and account switch.
Full CI and renewed real visual evidence still required. No claim that
the full-screen editor's underlying dock or native hardware is 1:1.
No provider, database write, new dependency or permission.
