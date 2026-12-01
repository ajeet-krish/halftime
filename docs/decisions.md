# Sideline Decision Log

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
