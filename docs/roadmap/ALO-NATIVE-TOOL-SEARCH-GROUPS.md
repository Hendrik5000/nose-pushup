# Native tool search: preserve the website's real groups

Actual Android/Web comparison #45 (body measurement, same search "Umfang")
showed an extra catalogue availability line and generic result grouping on
Android; the website displays just the hit count and the original tool
group. The native search now uses the same registered groups/order.

- Search has one live result count; the full catalogue keeps its availability
  summary, and every partial or unavailable tool keeps its own visible status.
- Search rows use the website's 38dp icon, 64dp minimum and 10dp spacing.
  Text and status can still wrap; there are no smaller touch targets.
- No-match state has the same "Alle anzeigen" action, and clearing restores
  the actual editable search field. Favorites/recent don't duplicate matches.
- Existing filtering, actions, owner scope and favorites editing are retained.

Local component tests cover 320/390/768 dp in both themes and original group
order, exact result identity, availability, zero results and clearing. Real
emulator/Web screenshot comparison is still required. No permissions, account
writes, network, provider, or database changes.
