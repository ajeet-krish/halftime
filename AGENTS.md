# Halftime (Solana Perps and Prediction Markets Hackathon)

Solo build: a match-grouped live PnL cockpit for soccer prediction markets. This one killer feature is the pitch. Submission deadline is Dec 8 2026, 4:00pm ET; target is the $50K main track pool. The PREDICT pm-AMM bounty is dropped: a side-feature market card is ineligible, so do no bounty work. Devnet play money only; never claim official data, custody, compliance, or returns.

## Quick Commands

```bash
cd halftime
npm install
npm run build
npm test
cargo test   # for programs/ once it exists
```

## Conventions

- TypeScript strict, no implicit any, no unchecked nulls.
- All money is bigint integer cents. Prices are scaled integer strings where 10000 = $1.00. No floats anywhere in money paths.
- React + Vite + @solana/kit (with @solana/react) planned. Avoid deprecated @solana/react-hooks and Gill.
- Fixture-first demo mode is the default for judging: the Jupiter Prediction API needs an API key and blocks US IPs. Live mode is a bonus with automatic fixture fallback and a visible "fixture data" badge.
- Soccer only. No NFL, no NBA official-data claims, per-competition data-rights config in place.
- Dispute stats use the 0.38% dispute rate and 13.9% flip rate. Never the old 33.5% figure.
- Read-only wallet, never sign a user trade. No custody, order matching, advice language, or "win more" claims.
- No em dashes, double hyphens, or dash equivalents in code, docs, or posts. Use commas, colons, parentheses.

## Project Map

- PLAN.md: architecture, phased build plan, judge demo script.
- RULES.md: hackathon rules, timeline, sponsor bounties.
- docs/research.md: verified Jupiter API, pm-AMM, dispute stats, competitor, and score-feed notes.
- halftime/: Vite React TS scaffold with src/App.tsx and src/data/source.ts (PredictionSource contracts).
- Target structure: halftime/src/data (PredictionSource adapters, fixture recorder), halftime/src/domain (grouping, money, discovery, rights), halftime/src/ui (MatchRail, PositionDrawer, DisclosureFooter), fixtures/, programs/ (thin Anchor provenance program).

## Status

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Contracts, integer cents money engine, fixtures, match grouping | Complete |
| 2 | Cockpit UI (match rail, drawer, topbar, disclosure footer) | Complete |
| 3 | Solana layer (memo provenance, verify, wallet), tests, review | Complete |
| 4 | Rebrand to Halftime, screenshots, GitHub, Vercel deploy | Complete |
| 5 | Videos (Loom) and hackathon submission (deadline Dec 8 4pm ET) | In Progress |

## Deep Docs

- Architecture: docs/architecture.md
- Decisions: docs/decisions.md
- Research: docs/research.md (exists)
- Reviews: docs/reviews.md
- Tests: docs/tests.md

Only research.md existed at plan time; all five deep docs exist now and each is appended as work reaches it.
