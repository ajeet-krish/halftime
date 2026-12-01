# Sideline Reviews

Last updated: 2026-12-01

## 2026-12-01 - Phase 2: Cockpit UI (React/TSX) review

Verdict: FAIL

Scope: src/App.tsx, src/ui/MatchRail.tsx, src/ui/PositionDrawer.tsx, src/ui/Topbar.tsx, src/ui/DisclosureFooter.tsx, src/index.css. Source: working tree under sideline/ (no git repo, no SHA available).

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Critical | src/ui/PositionDrawer.tsx:21-29 | scaledToDollarString treats scaled prices (10000 = $1.00) as cents (divides by 100), so entry/mark prices render 100x too large ($34.00 for a true $0.34) | Convert scaled to cents first (parseScaledToCents from src/data/source.ts:103, or parse_scaled(s) / 100n), then format cents; add a unit test at this boundary |
| High | src/ui/PositionDrawer.tsx:81-90 | Backdrop onClick={onClose} with no stopPropagation on the .drawer child: any click inside the drawer bubbles to the backdrop and closes the drawer | onClick on .drawer with e.stopPropagation(), or guard with event.target === event.currentTarget |
| High | src/ui/PositionDrawer.tsx:84 | aria-hidden="true" on the backdrop ancestor of the role="dialog" (line 92) hides the entire dialog from screen readers | Remove aria-hidden from the backdrop; keep aria-modal="true" on the dialog |
| Medium | src/ui/PositionDrawer.tsx:120-137 and src/index.css:433-448 | .drawer-kv .k and .drawer-kv .v selectors never used: dt/dd pairs render without those classes, key/value styling is dead, and .drawer-kv flex spreads all four pairs into one row | Render k/v spans (or restyle dt/dd) and make each row its own flex container |
| Medium | src/ui/PositionDrawer.tsx:59-73 | No focus trap and no focus restore to the invoking row on close (initial focus on close button only) | Trap Tab within the drawer, restore focus on unmount |
| Low | src/ui/PositionDrawer.tsx:22 | BigInt(s) bypasses the parse_scaled validation used for the same fields elsewhere | Use parse_scaled |
| Low | src/ui/PositionDrawer.tsx:44 | "match-pnl neutral" has no .match-pnl.neutral rule and diverges from MatchRail zero styling (bare "pos-pnl", MatchRail.tsx:73) | Define the modifier or drop it |
| Low | src/ui/PositionDrawer.tsx:85-89 | Redundant onKeyDown on a non-focusable backdrop; the window Escape handler (lines 63-73) already covers it | Delete the inline handler |
| Low | src/ui/PositionDrawer.tsx:158-162 | disputeSignal false and null both render "No dispute signal" although the contract marks null as unknown | Distinct copy for null |
| Low | src/App.tsx:18-24 and src/ui/MatchRail.tsx:54-60 | positionPnl duplicated; dollar-format helpers triplicated (MatchRail.dollars, PositionDrawer.centsToDollarString, PositionDrawer.scaledToDollarString) instead of reusing money.ts helpers | Hoist one formatter pair into domain/money |
| Low | src/index.css:4-16, src/main.tsx:1-9 | 2-space indent and single quotes against the 4-space convention requested for this phase | Normalize or document the repo convention (see HB-013) |
| Low | src/App.css (whole file) | Dead Vite scaffold styles referencing undefined tokens; never imported | Delete |
| Note | build and test | Reviewer session has no shell; npm run build and npm test not spot-verified | Run both before commit (HB-003) |

Passes: props wiring (App.tsx:117-133), bigint money totals (slate +$7.52 across 6 of 6 positions, 0 dropped), TS strict (no any, no non-null assertions in reviewed files), hooks rules and effect cleanup, stable list keys, em-dash and double-hyphen ban (ripgrep: 0 matches), snake_case money helpers, honesty copy in Topbar and DisclosureFooter, button-based position rows, focus-visible styles, prefers-reduced-motion.

Patterns for other agents: convert price formatters through the tested boundary helper (parseScaledToCents) instead of ad hoc division; never place role="dialog" inside an aria-hidden subtree; stopPropagation or target guards on modal backdrops. HB-013 occurrences incremented to 3: the C++ 4-space indent convention was carried into a TypeScript review checklist again.

## 2026-12-01 - Phase 2 Re-review: PositionDrawer fix pass

Verdict: PASS

All six targeted fixes verified in src/ui/PositionDrawer.tsx: scaledToDollarString converts scaled to cents first (line 22; hand-verified "3400" -> $0.34, "7100" -> $0.71, "10000" -> $1.00, size 2500 cents -> $25.00); backdrop click guard event.target === event.currentTarget (78-80); aria-hidden removed while role="dialog" aria-modal="true" retained (76-86); each key/value is its own div.drawer-kv with span.k and span.v (121-136, matches index.css:433-448); Tab trap on the drawer with focusables query and preventDefault when <=1 focusable (87-96); parse_scaled used (22, 70-71), zero PnL uses bare "match-pnl" (39), backdrop onKeyDown deleted, dispute three-state true/false/null (157-163). No new issues: no any, hooks deps correct, bigint-only money math, all class names resolve in index.css, no em dashes.

Residual findings (not blocking, carried or informational):

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low (residual from prior Medium) | src/ui/PositionDrawer.tsx:58-68 | Focus restore to the invoking row on close still not implemented (only the Tab trap half of the prior finding was addressed) | Capture the trigger element on open and refocus it on unmount |
| Info | src/ui/PositionDrawer.tsx:27-34 | centsToDollarString omits thousands grouping unlike format_cents_signed; dollar formatters still triplicated per prior Low finding | Hoist one formatter pair into domain/money |
| Info | src/ui/PositionDrawer.tsx:22 | Sub-cent scaled values truncate at cent display precision (for example "3450" -> $0.34) | Acceptable at cents precision; document if exact scaled display is ever needed |

Note: tsc clean, 22/22 vitest, vite build pass are orchestrator-reported and were not spot-verified (reviewer session has no shell access). Source reads of PositionDrawer.tsx, index.css, and money.ts were spot-verified directly.
