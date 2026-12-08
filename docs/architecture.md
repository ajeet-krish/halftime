# Halftime Architecture

Last updated: 2026-12-07

## Overview

Fixture-first game-day cockpit for soccer prediction markets with a dual-mode interface: **Demo Slate** (default, deterministic 10-tick live replay) and **Live Soccer Board** (today's ESPN fixtures paired with live Polymarket Gamma markets). Headline features: match-grouped live PnL, Match Story deep dive (fixture modeled xG + events timeline on Demo Slate; pulled possession and shots on Live Soccer Board), and double on-chain resolution provenance. React 19, TypeScript strict, Vite, app at the repository root.

## Data flow

1. **Prediction & Positions path**: `FixtureClient` (default, zero network) or `liveClient` (via allowlisted `/api/prediction` proxy) -> `PredictionSource` interface -> domain engine (`groupPositions`, integer-cents `money`, `exposure`, `replay`) -> React cockpit. Cross-venue and manual onboarding merges `polymarketPositions` (`/api/polymarket-positions`), `csvImport`, `heliusPositions` (devnet SPL scan), and session-only `ManualEntryForm` into `effectivePositions`.
2. **Live Scores & Stats path**: `FixtureStatsClient` (default, modeled xG + match events timeline, labeled "modeled xG, fixture data") on Demo Slate; `espnBoard` + `espnStatsClient` on Live Soccer Board, fetching on-demand ESPN summary stats focused on pulled possession and shots (no live xG fabricated). `useLivePolling` polls live feeds and merges polled stats into `statsByMatch` without wiping live board stats.
3. **Discovery path**: rules-based `suggestMarkets` in `src/domain/discovery.ts` -> `DiscoveryStrip` and `ForecastsTicker`. Live discovery uses `polymarketDiscovery` via `/api/polymarket` (keyless Polymarket Gamma through an allowlisted proxy), while Jupiter Prediction API remains US-blocked for judging so fixtures stay the default.
4. **Solana layer**: SPL Memo provenance remains primary, Anchor `resolution_record` (`ChainHead` PDA) is the verified second record, `/api/rpc` proxies allowlisted read-only Helius JSON-RPC methods, `heliusWs` watches Solana accounts over WebSocket, and `heliusPositions` scans non-zero devnet SPL token accounts for `OnChainHoldings`.

## UI & Layout System

- **Liquid Glass 3-column bento grid** (`index.css`, `hud.css`) unifying Demo Slate (`MatchRail`), `LiveSoccerBoard`, `FuturesRail`, and `DiscoveryStrip`, with `GlassCursor` and `ToastStack`.
- **View Transition expansion**: clicking a match card expands it smoothly via View Transitions while keeping `Topbar` and the pinned game summary score strip fixed above the fold. The right-edge HALFTIME sidebar was removed in commit `3ec4ff3`.
- **Search & live feed health**: `SearchFilterBar` provides text search, league pills, live-only filtering, and `FeedStatusBar` / status pills for Helius RPC, Helius WS, ESPN, Polymarket, and Jupiter.

## Position schema v2

- Existing fields unchanged (marketId, matchId, eventPubkey, side, sizeCents bigint, entryPriceScaled, markPriceScaled, venue, resolutionAuthority, criteriaText, disputeSignal).
- New optional fields: `marketQuestion`, `marketType: MATCH_RESULT | FUTURES | PROP`, `tournamentId`, `resolvesWhen`.
- `marketType` drives grouping with strict precedence: (1) a `FUTURES` position with a non-empty string `tournamentId` goes to its tournament bucket; the FUTURES check runs before any match bucketing, so even a FUTURES position with a valid `matchId` lands in the tournament. (2) A FUTURES position with a missing or empty `tournamentId` goes to Unmatched. (3) All other positions (MATCH_RESULT, PROP, or any legacy row without `marketType`) follow only the matchId rules: `matchId` null or not found in matches means Unmatched, otherwise the match group. `tournamentId` is ignored for non-FUTURES rows; there is no tournament fallback for PROP.

## Grouping second axis

`groupPositions` now returns a `GroupingResult` that gains `tournamentGroups: { tournamentId, label, positions }[]` alongside the existing match groups. Bucketing follows three rules in order: (1) a position with `marketType` FUTURES and a non-empty string `tournamentId` goes to its tournament bucket (FUTURES is checked first, before any match bucketing, so a FUTURES position with a valid `matchId` still goes to the tournament); (2) a FUTURES position with a missing or empty `tournamentId` goes to Unmatched; (3) all other positions follow only the matchId rules (`matchId` null or not found in matches means Unmatched, otherwise the match group), with `tournamentId` ignored. Futures positions (for example a Champions League champion market) land in a tournament group instead of being forced onto a fictional kickoff time, and there is no tournament fallback for PROP or other non-futures positions.

## Discovery

`src/domain/discovery.ts` holds readable, rules-based ordering of suggested markets, each with a rationale code: `HOLDS_MATCH` (links to a fixture match), `HOLDS_TEAM` (team name appears in your positions), `HOLDS_TOURNAMENT` (tournament link). The strip surfaces these on the cockpit; the code is linked from a UI tooltip.

## Solana layer

- SPL Memo provenance records on devnet REMAIN the primary record: canonical JSON, SHA-256 record hash, memo format `halftime:v1:{...}` with `priorHash` chain (genesis 64 zeros).
- Anchor promoted to build slot (Phase 5): minimal ChainHead PDA program in `programs/` with one `append_record` instruction storing `lastHash` and a `count`. LiteSVM tests via `cargo test`, `program_autofixer` on all Rust, Solana Playground devnet deploy as the fallback if the local toolchain slips.
- Anchor is a verified SECOND record with a hard Dec 6 cutoff; the demo never depends on it. Wallet-signed write stays gated (Option C).
- Writer: dedicated devnet driver keypair via CLI script (single-writer pattern). Connected wallet is read-only.
- Verify: local recompute plus on-chain `getTransaction` byte-compare, with explorer links; ChainHead verification reads the PDA `count` and `lastHash` when the program is deployed.

## Components (current)

| Path | Contents |
|------|----------|
| `api/` | Allowlisted read-only Vercel serverless proxies: `rpc.ts`, `prediction.ts`, `polymarket.ts`, `polymarket-positions.ts` |
| `src/data` | `source.ts`, `fixtureClient.ts`, `liveClient.ts`, `statsSource.ts`, `fixtureStatsClient.ts`, `espnBoard.ts`, `espnStatsClient.ts`, `polymarketDiscovery.ts`, `polymarketPositions.ts`, `csvImport.ts`, `useLivePolling.ts` |
| `src/domain` | `money.ts`, `grouping.ts`, `discovery.ts`, `exposure.ts`, `replay.ts` |
| `src/ui` | `Topbar`, `SearchFilterBar`, `FeedStatusBar`, `ForecastsTicker`, `MatchRail`, `LiveSoccerBoard`, `MatchStory`, `MatchEvents`, `XgChart`, `FuturesRail`, `DiscoveryStrip`, `OnChainHoldings`, `ImportPositionsPanel`, `ManualEntryForm`, `PositionDrawer`, `VerifyCard`, `WalletChip`, `ToastStack`, `GlassCursor`, `DisclosureFooter` |
| `src/solana` | `config.ts`, `provenance.ts`, `verify.ts`, `anchorRecord.ts`, `wallet.tsx`, `heliusPositions.ts`, `heliusWs.ts` |
| `scripts/` | `record-provenance.ts`, `append-anchor-record.ts`, `capture-fullpage.mjs`, `test-site.mjs` |
| `programs/` | `resolution_record` Anchor `ChainHead` program (`initialize`, `append_record`) + LiteSVM tests |
| `fixtures/` | `slate-soccer-3matches.json`, `stats-soccer-3matches.json`, `discovery-catalog.json`, `provenance-proof.json`, `anchor-proof.json` |

## Data sources (research pass 2)

- Live stats: ESPN hidden JSON (`site.api.espn.com`) primary (free, CORS-open, seconds latency), API-Football free tier backup (100 requests/day).
- xG: live xG is gated because only FotMob unofficial provides it; default is fixture-modeled xG labeled "modeled xG, fixture data". No live-xG or official-data claims.
- Markets: Jupiter Prediction API blocks US IPs, so fixtures remain the judging default with a visible fixture badge; Polymarket Gamma is keyless and US-readable for discovery (optional Vercel proxy).
- Futures: Polymarket and Jupiter carry tournament markets (verified: "UEFA Champions League: 2027 Champion" exists); a Futures rail plus tournament grouping covers them.

## Tech decisions

- bigint integer cents (10000 = $1.00 scaled prices); no floats in money paths. xG uses the same scaled-integer convention (10000 = 1.0 xG).
- `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet`; avoid deprecated `@solana/react-hooks` and Gill.
- Fixture-first because the Jupiter Prediction API needs an API key and blocks US IPs; soccer only (no NFL, no NBA official-data claims).
- Strict cut order for scope: manual entry, live adapters, win-prob chips, season depth, Golden Boot leaderboard. Win-probability is labeled implied price, not prediction.
