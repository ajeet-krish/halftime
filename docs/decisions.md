# Halftime Decision Log

Last updated: 2026-12-01

## 1. Main track only; pm-AMM bounty dropped

- Context: the PREDICT pm-AMM bounty requires pm-AMM as a core part plus real on-chain traction.
- Decision: submit to the main track only; do no bounty work.
- Rationale: a side-feature market card is ineligible and the traction bar is unreachable in 3 days. Trade-offs: no bounty odds, full focus on the cockpit.

## 2. One killer feature

- Context: solo build with a 3 day window.
- Decision: match-grouped live PnL cockpit only; cut discovery strip, share cards, hockey, rights matrix, and property-test suite (3 targeted tests instead).
- Rationale: one deep feature is the pitch. Trade-offs: smaller surface area and a narrower demo.

## 3. Corrected deadline and prize pool

- Context: the plan previously said Dec 5 and a $100K pool.
- Decision: plan against Dec 8 2026, 4:00pm ET, and the $50K main track pool.
- Rationale: official rules corrected on 2026-12-01. Trade-offs: one extra day of runway, a smaller headline pool.

## 4. Dispute statistics corrected

- Context: the plan carried 3,005 disputes and a 33.5% flip rate.
- Decision: use the 0.38% dispute rate (BullpenBrief) and the 13.9% flip rate (polym.uk); the 3,005 and 33.5% figures are banned as unverified.
- Rationale: fetched sources contradict the plan figures. Trade-offs: smaller numbers that survive scrutiny.

## 5. Fixture-first demo

- Context: the Jupiter Prediction API needs an API key and blocks US IPs.
- Decision: fixtures are the default; live mode is a bonus with automatic fallback.
- Rationale: a judgeable demo with zero network dependency. Trade-offs: live data is not guaranteed.

## 6. Provenance transport and signer

- Context: Anchor needs a program build, an IDL, and deploy time.
- Decision: SPL Memo on devnet; Anchor is upside-only behind a 12:00/15:00 Dec 3 cutoff; driver keypair script is mandatory, connected wallet write is gated stretch (Option C).
- Rationale: zero deploy risk for provenance. Trade-offs: no program logic on chain, weaker showcase.

## 7. Indent convention

- Context: user decision on 2026-12-01 after mixed indentation in the Vite scaffold.
- Decision: 4 space indent for TS and TSX; Vite generated CSS and `main.tsx` left at defaults.

## 8. Expansion wave approved

- Context: the plan had cut discovery, and the solo build needed a second headline beyond match-grouped PnL.
- Decision: add Match Story as the second headline (a sub-panel of the match card, deepening it rather than competing with it), restore discovery as a MUST deliverable (RFS point b), and adopt a strict cut order: manual entry, live adapters, win-prob chips, season depth, Golden Boot leaderboard.
- Rationale: the expansion window is real and discovery was cut by plan, not by rules. Trade-offs: more surface area to test before Dec 8, so the cut order protects the demo if time runs short.

## 9. Anchor program promoted to build slot

- Context: decision 6 made Anchor upside-only behind a Dec 3 timebox; the user explicitly directed promotion on 2026-12-01.
- Decision: build the minimal ChainHead Anchor program in Phase 5 with a hard Dec 6 cutoff. Memo provenance stays the primary record, Anchor is a verified second record, and the demo never depends on it.
- Rationale: explicit user directive plus a cheap one-instruction program. Trade-offs: build time spent on a record the demo can run without, mitigated by the hard cutoff.

## 10. Stats honesty

- Context: live stats and xG sources from research pass 2 carry licensing and reliability caveats (ESPN undocumented, FotMob unofficial only for live xG).
- Decision: fixture-modeled xG is the default and is labeled in-chart as "modeled xG, fixture data"; live stats come from the ESPN free API behind a toggle; no official-data or live-xG claims; win-probability is labeled implied price, not prediction.
- Rationale: judges will run fixtures (Jupiter is US-blocked) and the rules ban official-data claims. Trade-offs: the default demo shows modeled rather than live numbers, so the toggle and labels must be obvious.

## 11. Position import strategy

- Context: judges on US IPs cannot reach the Jupiter positions endpoint, but real identities need real imports.
- Decision: wallet auto-import via Jupiter is the primary path for real identities (US-blocked for judges, so fixtures stay the judging default); manual add-position is tertiary and visibly marked as manual.
- Rationale: primary path demonstrates the real product; fixture default keeps judging reproducible. Trade-offs: manual entry is deprioritized and marked, so it gets the least polish.
