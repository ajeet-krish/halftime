# Halftime (Solana Perps and Prediction Markets Hackathon)

Solo build: a match-grouped live PnL cockpit for soccer prediction markets. This one killer feature is the pitch. Submission deadline is Dec 8 2026, 4:00pm ET; target is the $50K main track pool. The PREDICT pm-AMM bounty is dropped: a side-feature market card is ineligible, so do no bounty work. Devnet play money only; never claim official data, custody, compliance, or returns.

## Quick Commands

```bash
cd halftime
npm install
npm run build
npm test
cargo test   # Rust LiteSVM tests for programs/resolution_record
```

## Conventions

- TypeScript strict, no implicit any, no unchecked nulls.
- All money is bigint integer cents. Prices are scaled integer strings where 10000 = $1.00. No floats anywhere in money paths.
- React 19 + Vite + @solana/kit (with @solana/react and @solana/kit-plugin-wallet). Avoid deprecated @solana/react-hooks and Gill.
- Fixture-first demo mode is the default for judging: the Jupiter Prediction API needs an API key and blocks US IPs. Live mode is a bonus with automatic fixture fallback and a visible "fixture data" badge.
- Soccer only. No NFL, no NBA official-data claims, per-competition data-rights config in place.
- Dispute stats use the 0.38% dispute rate and 13.9% flip rate. Never the old 33.5% figure.
- Read-only wallet, never sign a user trade. No custody, order matching, advice language, or "win more" claims.
- No em dashes, double hyphens, or dash equivalents in code, docs, or posts. Use commas, colons, parentheses.

## Project Map

- PLAN.md: architecture, phased build plan, judge demo script.
- RULES.md: hackathon rules, timeline, sponsor bounties.
- docs/research.md: verified Jupiter API, pm-AMM, dispute stats, competitor, and score-feed notes.
- `halftime/api/`: Vercel serverless read-only proxies (`rpc.ts`, `prediction.ts`, `polymarket.ts`, `polymarket-positions.ts`).
- `halftime/src/data/`: `source.ts`, `fixtureClient.ts`, `liveClient.ts`, `statsSource.ts`, `fixtureStatsClient.ts`, `espnBoard.ts`, `espnStatsClient.ts`, `polymarketDiscovery.ts`, `polymarketPositions.ts`, `csvImport.ts`, `useLivePolling.ts`.
- `halftime/src/domain/`: `money.ts`, `grouping.ts`, `discovery.ts`, `exposure.ts`, `replay.ts`.
- `halftime/src/solana/`: `config.ts`, `provenance.ts`, `verify.ts`, `anchorRecord.ts`, `wallet.tsx`, `heliusPositions.ts`, `heliusWs.ts`.
- `halftime/src/ui/`: Liquid Glass 3-column bento cockpit (`Topbar`, `SearchFilterBar`, `FeedStatusBar`, `ForecastsTicker`, `MatchRail`, `LiveSoccerBoard`, `MatchStory`, `MatchEvents`, `XgChart`, `FuturesRail`, `DiscoveryStrip`, `OnChainHoldings`, `ImportPositionsPanel`, `ManualEntryForm`, `PositionDrawer`, `VerifyCard`, `WalletChip`, `ToastStack`, `GlassCursor`, `DisclosureFooter`).
- `halftime/programs/resolution_record/`: deployed devnet Anchor `ChainHead` provenance program + LiteSVM tests.
- `halftime/fixtures/`: synthetic slate, stats, discovery catalog, devnet provenance proof, Anchor proof.

## Status

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Contracts, integer cents money engine, fixtures, match grouping | Complete |
| 2 | Cockpit UI (match rail, drawer, topbar, disclosure footer) | Complete |
| 3 | Solana layer (memo provenance, verify, wallet), tests, review | Complete |
| 4 | Rebrand to Halftime, screenshots, GitHub, Vercel deploy | Complete |
| 5a-5g | Match Story xG, futures rail, discovery, exposure, Anchor provenance, replay, events | Complete |
| 5h | Live proxies, Helius WS/SPL holdings, ESPN live board, Polymarket/CSV import, Liquid Glass bento redesign | Complete |
| 6 | Videos (Loom) and hackathon submission (deadline Dec 8 4pm ET) | In Progress |

## Deep Docs

- Architecture: docs/architecture.md
- Decisions: docs/decisions.md
- Research: docs/research.md (exists)
- Reviews: docs/reviews.md
- Tests: docs/tests.md
- Video Guide: docs/video-guide.md

Only research.md existed at plan time; all five deep docs exist now and each is appended as work reaches it.
