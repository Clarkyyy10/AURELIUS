# 3D ring detail, exploded view and part guide — design

Date: 2026-12-10. Decision: D-31 in `docs/decisions.md`. Requirements: FR-05 (3D view updates with every option), FR-06 (estimate), FR-47 (owner-set rates).

## Why

The team wants the customizer's 3D ring to look close to the real piece (for customers) and to show how a ring is built and how the estimate is made (for the capstone defense). Inspiration: a standalone "3D Ring Studio" prototype (exploded view, tap a part to learn about it).

## Goals

- More realistic rings: real facets for every cut, fire in clear stones, curved claw prongs, basket rails.
- "Separate the parts": band, head (basket, bezel, mount, arches), prongs, center stone, side stones.
- Part guide: tap a part, its label or its list button → plain explanation, specs and the estimate line it is counted in.
- Everything follows `docs/design/DESIGN.md` (monochrome UI, Inter and Cormorant, square corners, no colour-only states).

## Non-goals and anti-goals

- No per-part prices. Prices come only from owner-set rates; a part only points to its estimate line.
- No second ring designer and no sample prices (the prototype's ₱65,000 per carat etc. are not used).
- Pendants, earrings and the other pieces are not separated yet; they show the reason instead.
- No photoreal CAD models or ray-traced diamond shader (too heavy for the 5-second, mid-range-phone target).

## Approaches considered

1. **Build it into `/customize` (chosen).** One viewer, every ring style and setting, real options and prices. More work: every style's pieces had to be tagged.
2. **Port the prototype as its own `/design` page.** Fast and identical to the artifact, but a second designer with a solitaire only and invented prices that would disagree with quotations, in a dark-gold look that breaks the design system.

## How it works

- `src/lib/customization/parts.ts` — pure part data: ids, titles, other names, explanations, specs, estimate line, separation distances, the "why unavailable" reason. Tested.
- `src/components/customization/studioStore.ts` — a small external store (separation amount, selected part, labels on/off, parts present, scene objects per part). Loads no 3D code.
- `src/components/customization/studio.tsx` — in the scene: `Part` wrapper (moves, glows, tap to select), `PartGlow`, `LabelProjector` (positions the DOM labels every frame), `ExplodeDriver` (400 ms tween or instant).
- `rings.tsx` / `parts.tsx` tag the band, setting, prongs, center and side stones; instanced accent stones and beads move along their own normals.
- `JewelryScene.tsx` — `StudioCamera` keeps the separated piece in frame without resetting the user's angle, glides to a selected part, and shifts the picture left while the desktop card is open.
- `JewelryViewer.tsx` — `StudioViewer`: dark studio frame, view buttons, Separate/slider/Part names/Rotate, the parts list, keyboard keys.
- `PartCard.tsx` — the card (over the 3D view from `lg`, under the controls below it). `EstimateSummary` marks the selected part's line.

## Left to the builder / open

- The charcoal studio background needs the team's yes (DESIGN.md says "grey and white").
- Fire thresholds (cores and memory) are a rough guess; adjust after testing on the target phones.
- Labels can overlap at some angles; hiding labels behind the piece is a possible follow-up.
