# Native profile: visual comparison #29 follow-up

The real paired native/Web settings screenshot for source 60c830bd (visual run #29) confirms the
profile card is now 342 dp wide on both clients. Android still inserts a success status line before
level statistics, displacing the rest of the profile, and uses a circular camera surface where Web
uses a rounded square.

Use a 44 dp camera surface with 14 dp corners. For a ready or empty account banner, show its status
inside the expanded profile editor and as an accessibility hint on the edit button instead of
a separate collapsed row. Loading, saving, conflict, unavailable and guest messages remain visible
when collapsed; all states are visible in the editor. No save behavior, identity, progress or
privacy scope changes. Actual JSX verifies the collapsed/expanded and conflict branches and camera
shape at 320/390 dark/light. A new measured screenshot is still needed.

The same #29 Tools screenshot shows Web's three context tabs below scrolling content and above
the main Dock. The native context segment now matches Web TopNav's routes: Werkzeuge, Apps,
Marketplace, shown on Tools/Marketplace only, hidden while the keyboard is visible. Buttons use
the real app navigation callback, verify the current account and route, keep the full available
width at small screen and large font settings, and do not replace the ordinary Dock.
