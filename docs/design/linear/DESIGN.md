---
name: Linear public website design reference
source: https://linear.app/
observed: 2026-12-27
scope: Public marketing homepage and visible product illustration; not the signed-in app
viewport: {width: 1363, height: 936}
theme: dark
colors:
  outer-page: '#ffffff'
  primary-surface: '#08090a'
  secondary-surface: '#1c1c1f'
  tertiary-surface: '#232326'
  text-primary: '#f7f8f8'
  text-secondary: '#d0d6e0'
  text-tertiary: '#8a8f98'
  border-primary: '#23252a'
  border-secondary: '#34343a'
  accent: '#7170ff'
  brand-background: '#5e6ad2'
  brand-text: '#ffffff'
  cta-background: '#e5e5e6'
  cta-text: '#08090a'
typography:
  family: 'Inter Variable'
  fallback: ['SF Pro Display', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif']
  mono: ['Berkeley Mono', 'ui-monospace', 'SF Mono', 'Menlo', 'monospace']
  body: {size: '16px', weight: 400, line_height: '24px'}
  h1: {size: '44px', weight: 590, line_height: '44px', tracking: '-0.44px'}
  h2: {size: '32px', weight: 590, line_height: '40px', tracking: '-0.16px'}
  cta: {size: '15px', weight: 510, line_height: '40px'}
radii:
  pill-cta: '9999px'
spacing:
  observed-hero-outer-inline-padding: '46px'
  observed-hero-inner-inline-padding: '32px'
  observed-cta-horizontal-padding: '16px'
  root-page-max-width-token: '1024px'
  observed-hero-width: '1194px'
components:
  primary-cta: {height: '40px', border: '1px solid #e5e5e6', fill: '#e5e5e6', text: '#08090a', radius: '9999px'}
  secondary-cta: {height: '40px', fill: 'rgba(255,255,255,0.05)', text: '#f7f8f8', radius: '9999px'}
  header: {observed-height: '73px'}
---

# Linear: Design reference for Alo

## Overview

Linear’s public landing page demonstrates restraint: a nearly black main canvas inside a white outer announcement area, large precise typography, compact navigation, and a product illustration as the focal visual. A strong headline and primary action lead; content below progresses through discrete product sections. This is a reference for design principles, not a clone or endorsement. The signed-in app was not inspected.

## Colors

Use a three-level surface hierarchy. Near-black defines the canvas; slightly raised charcoal supports panels; darker, low-contrast borders divide dense information. Bright neutral text and white primary actions do the heavy lifting. Violet is a reserved semantic accent, not an instruction to color every control. The public homepage's outer page is white; the dark main container, not the body element, provides the visual backdrop. In Alo preserve its existing true-black setting where requested; use surface contrast only for functional separation. Check readable text/controls in both themes.

## Typography

The observed page uses Inter Variable with system fallbacks. At the measured viewport, the main headline is 44/44 px, weight 590; section headings 32/40 px, weight 590. Body is 16/24 px, weight 400. Calls to action use 15 px, weight 510. Headings are deliberately tighter; body and interface labels are calmer. For Alo prefer existing licensed/local font assets and system fallback; do not copy font binaries. Reserve monospace for identifiers, logs, or code. Do not carry marketing heading sizes into compact everyday settings screens.

## Layout

A calm horizontal header, spacious left-aligned opening message, paired primary/secondary CTA, and large framed product illustration. The two measured hero containers have 46 px and 32 px inline padding, respectively; the visible headline box is 1194 px wide. The root token `--page-max-width` is 1024 px but does not describe every container. Keep widths responsive rather than forcing those desktop measurements. Product navigation and the content panel form a clear hierarchy, with thin dividers and minimal ornament.

For Alo's Leitstelle, use a compact left navigation on wide screens, a main task view, and an optional contextual detail panel. Use a single pane and explicit back navigation on narrow phones. Preserve existing dock semantics, safe-area spacing and the user's custom layout. These are proposed adaptations, not measurements of Linear's authenticated app.

## Elevation and borders

Panels are separated by subtle lines and closely related charcoal surfaces. Avoid nested high-contrast card borders. The observed primary CTA uses a soft layered black shadow; the secondary uses a low-alpha inset highlight and restrained black outer shadow. Use a small, purposeful elevation difference only for popovers, dialogs or selected controls. On large flat areas, favor spacing and a lightweight divider instead of a shadow. Distinct states must remain visible without relying on color alone.

## Components

- **Primary CTA:** light fill, dark label, 40 px observed height, 16 px horizontal padding, pill radius. For mobile Alo controls recommend at least 44 px hit targets; do not shrink interaction areas to match the marketing reference.
- **Secondary CTA:** low-opacity white fill, light label, identical observed height/radius; preserve a visible focus ring and disabled state.
- **Navigation:** short labels, high-priority actions grouped on the right, restrained selected state. Use compact icon + label pairs in app navigation; avoid icon-only controls when meaning is ambiguous.
- **Task rows and filters:** use text hierarchy, status chips, subtle dividers, and clear selected/filter summaries. Keep most metadata on demand. This is a design recommendation informed by the visible public product illustration, not a reproduction of Linear's task UI.
- **Product visuals:** use original Alo data and illustrations, not Linear screenshots or assets in production; keep them contextual, not decoration.

## Do / don't

- Do establish one clear primary action, consistent rhythm, and clear status/error/empty states.
- Do respect mobile and keyboard navigation, focus visibility, reduced motion and adequate contrast. Check 320, 390 and desktop widths when implementing.
- Do keep action labels and layouts stable; avoid noisy animations.
- Don't import the proprietary logo, screenshots, illustrations, font binaries, or source CSS. This document contains measured tokens and original guidance only.
- Don't represent a marketing website screenshot as proof of the authenticated app or mobile behavior.
- Don't replace existing Alo theme settings or user preferences without explicit design decisions.

## Sources and evidence

- [Linear homepage](https://linear.app/): public HTML and direct desktop visual inspection, including screenshot and read-only computed CSS values on 2026-12-27. Root CSS custom properties and selected visible elements supplied the exact values above; no private account accessed.
- [Context.dev taste workflow](https://www.context.dev/taste.md): fetched using curl; keyless HTML endpoint returned HTTP 401 in this environment. No key or external credits used. Direct public HTML/CSS and browser inspection used as documented fallback. Brand API extraction and full-page screenshot from Context.dev were not verified.
- Mobile viewport measurements, interactive authenticated components, complete token inventory, exact decorative card radii and comprehensive motion timings are not verified; they are deliberately omitted. The next implementation should test these on original Alo screens before shipping.
