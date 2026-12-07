# Halftime Design System (`DESIGN.md`)

This document locks every design decision for the Halftime cockpit UI (`halftime/`), combining **Liquid Glass minimalism** with **Marathon HUD** accents, informed by Polymarket, Kalshi, and JustSpark.

## 1. Product Goal & Audience
- **Primary Job-to-be-Done**: Match-grouped live PnL cockpit for soccer prediction markets on Solana devnet (play money, read-only wallet, fixture-first demo slate + live soccer board).
- **Audience**: Active sports prediction market traders and hackathon judges who need instant scannability across live scores, position PnL, implied probabilities, and on-chain provenance.

## 2. Reference Anchors
- **Polymarket**: Scannable market cards, tactile YES/NO pills, prominent top search bar, clear probability hierarchy.
- **Kalshi**: Institutional legibility, crisp tabular numbers (`tabular-nums`), league filter tabs, high-trust status clarity.
- **JustSpark**: Snappy tactile motion, glossy/glassy interactive buttons, lively hover/press micro-feedback, expressive color pops.
- **Marathon HUD**: Acid volt accents, condensed score/PnL display typography, collapsible right-edge telemetry rail, live-only corner ticks.

## 3. Surface, Theme & Color Palette
- **Ground**: `#07090D` (Obsidian) with subtle 56px architectural grid and soft radial depth.
- **Liquid Glass Surfaces**:
  - `--glass-bg`: `rgba(14, 19, 27, 0.68)`
  - `--glass-bg-elevated`: `rgba(20, 27, 38, 0.78)`
  - `--glass-specular`: `rgba(255, 255, 255, 0.14)`
  - `--glass-border`: `rgba(255, 255, 255, 0.09)`
  - `--glass-inner-shadow`: `inset 0 1px 0 rgba(255, 255, 255, 0.14), inset 0 -1px 0 rgba(0, 0, 0, 0.35)`
- **Ink (WCAG AA compliant >= 4.5:1)**:
  - `--ink`: `#F2F5F8`
  - `--ink-dim`: `#94A3B8`
- **Accents & Semantic Colors**:
  - `--acid`: `#C8FF00` (Marathon volt lime: primary HUD accent, live indicators, focus rings)
  - `--cyan`: `#38E8FF` (Electric cyan: live/verify accent, sync status)
  - `--pnl-up`: `#3DFF88` (Mint: positive PnL, YES pills)
  - `--pnl-down`: `#FF4D6A` (Coral: negative PnL, NO pills, disputes)
  - `--flare`: `#FF6B2B` (Amber-orange: secondary match/event highlight)

## 4. Typography & Hierarchy
- **Display (Scores, PnL Hero, Team Abbreviations)**: `"Big Shoulders Display", "Archivo", sans-serif` (weights 700, 800, 900).
- **Body & UI Copy**: `"Inter", system-ui, sans-serif` (weights 400, 500, 600, 700).
- **Data, Odds, Timestamps, Badges**: `"IBM Plex Mono", ui-monospace, monospace` (weights 400, 500, 600, 700) with `font-variant-numeric: tabular-nums`.

## 5. Layout, Navigation & Density
- **Container**: `max-width: 1140px` centered cockpit shell.
- **Topbar**: Floating sticky Liquid Glass Topbar (`border-radius: 16px`, `backdrop-filter: blur(20px) saturate(140%)`) housing brand tile, status/RPC badges, `WalletChip`, and Slate PnL readout.
- **Feed & Mode Bar**: Segmented mode toggle (`Demo slate` / `Live soccer board`) with sliding glass pill indicator, feed health pills, and `Sync now` tactile button.
- **Search & League Filter Bar**: Integrated Liquid Glass pill search bar (`Cmd+K` or `/` shortcut) paired with horizontally scrollable league filter pills (`All`, `Live`, plus dynamic competition pills).
- **Right-Edge Marathon Rail**: Collapsible telemetry rail visible at `>=1380px` with a tactile toggle button.

## 6. Hero / Focal Moment
- Prominent **Slate PnL Hero** in the topbar + interactive **Live Score Strip** (clicking a score chip scrolls to and expands the match card) + **2-column Expandable Match Grid** where an expanded match card spans full width as the focal stage.

## 7. Component Geometry & Elevation
- **Radii**:
  - Match cards & outer windows: `16px`
  - Drawer / modal panels: `16px 0 0 16px` (desktop), `20px 20px 0 0` (mobile bottom sheet)
  - Search bar & filter/mode pills: `999px`
  - Inner buttons, inputs, YES/NO pills: `10px` / `8px`
- **Depth & Glass Discipline**:
  - Apply `backdrop-filter` strictly to outer glass shells (topbar, search bar, match cards, discovery cards, drawer, toast stack). Never stack nested `backdrop-filter` layers inside cards; use translucent tinted fills and 1px specular borders for nested rows and pills.
  - **Live Corner Ticks**: `.match-card.is-live` displays crisp 12px L-shaped `--acid` corner brackets around the glass frame. Non-live cards remain clean minimalist glass.

## 8. Motion & Micro-Interactions
- **Timing Curves**:
  - `--ease-snappy`: `cubic-bezier(0.22, 1, 0.36, 1)`
  - `--ease-spring`: `cubic-bezier(0.34, 1.56, 0.64, 1)`
- **Tactile Feedback**: `160-200ms` hover lift (`translateY(-1px)`) and press detent (`transform: scale(0.97)` on `:active`).
- **Transitions**:
  - View Transitions (`360ms var(--ease-snappy)`) on match card expansion.
  - Spring-slide `PositionDrawer` (`320ms var(--ease-snappy)`).
  - Staggered card entrance (`transform` + `opacity` only).
- **RGB Glitch Restraint**: Reserve RGB glitch-flip strictly for live score changes (`.score-bug .score-flip`). Remove idle and hover glitches from brand text, team abbreviations, and buttons.
- **GlassCursor**: Subtle dual-blob ambient refraction lens behind frosted cards (disabled on coarse pointers and `prefers-reduced-motion`).

## 9. Imagery, Media & Iconography
- **Icons**: Clean `1.5px` stroke inline SVG icons (`halftime/src/ui/Icons.tsx`) for search, close, refresh, wallet, copy, check, filter, chevron, external link, and rail toggle.
- **Data Viz**: Luminous liquid-glass implied probability bars and xG charts with tabular mono readouts.

## 10. Interactive States & Edge Cases
- **Loading**: Frosted glass shimmer skeletons (`.glass-skeleton`, `.skeleton-card`) using GPU-composited `transform` shimmer.
- **Empty States**: Interactive empty state with a tactile `Clear filters` glass button when search/league filters match zero cards.
- **Toasts**: Bottom-right Liquid Glass `ToastStack` (`role="status"`, `aria-live="polite"`) for sync, wallet copy/paste, manual position add, and CSV import.
- **Mobile Drawer**: Bottom-sheet presentation below `640px` with centered drag-handle pill indicator.

## 11. Responsive & Accessibility Targets
- **Viewports**: Desktop `1440x900` and Mobile `390x844`.
- **Touch Targets**: `>=44px` minimum interactive target height/width on mobile and drawer controls.
- **Keyboard**: `Cmd+K` / `/` focuses search, `Escape` closes drawer or clears/blurs search, visible `:focus-visible` volt/cyan outline rings.

## 12. Hard Exclusions (Anti-Taste)
- No purple/indigo AI mesh gradients or generic 3-column SaaS feature grids.
- No layout-shifting animations (`width`, `height`, `top`, `left`); animate only `transform`, `opacity`, `clip-path`, `color`, `background-color`, and `box-shadow`.
- No heavy stacked blurs that degrade 60fps scrolling or drop WCAG AA contrast (`<4.5:1` body text).
- No idle or ambient glitch loops.
- No em dashes or double hyphens in UI copy, docs, or comments.
