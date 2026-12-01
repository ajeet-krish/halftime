# Halftime Architecture

Last updated: 2026-12-01

## Overview

Fixture-first game-day cockpit for soccer prediction markets. Headline features: match-grouped live PnL, plus the Match Story deep dive as the second headline (a sub-panel of the match card that deepens it rather than competing with it). React 19, TypeScript strict, Vite, app in `halftime/`.

## Data flow

Prediction path: `FixtureClient` (default, zero network) or live Jupiter adapter -> `PredictionSource` interface -> domain engine (`groupPositions`, integer-cents money) -> React cockpit (`Topbar`, `MatchRail` with Match Story sub-panel, `PositionDrawer`, `DiscoveryStrip`, `FuturesRail`, `DisclosureFooter`).

Stats path (new Phase 5 branch): `FixtureStatsClient` (default) or `StatsSource` adapter (`src/data/statsSource.ts`, ESPN hidden JSON primary, API-Football free backup) -> `XgChart` (hand-rolled SVG step chart, scaled integers 10000 = 1.0 xG) and Match Story panels. Fixture-modeled xG is the default and is labeled in-chart as "modeled xG, fixture data".

Discovery path: rules-based `suggestMarkets` in `src/domain/discovery.ts` -> `DiscoveryStrip`. Live feed is Polymarket Gamma (keyless, US-readable) with an optional Vercel proxy because Gamma CORS is unknown; Jupiter is blocked for US IPs so fixtures stay the judging default.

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

## Components (Phase 5 target)

| Path | Contents |
|------|----------|
| `src/data` | source contracts, `fixtureClient`, `statsSource.ts`, `fixtureStatsClient.ts` |
| `src/domain` | `money`, `grouping` (match axis + `tournamentGroups` axis), `discovery`, `rights` |
| `src/ui` | `Topbar`, `MatchRail` (match card + Match Story sub-panel), `PositionDrawer`, `DisclosureFooter`, `WalletChip`, `VerifyCard`, `XgChart`, `DiscoveryStrip`, `FuturesRail` |
| `src/solana` | `config`, `provenance`, `verify`, `wallet` |
| `scripts/` | `record-provenance.ts` |
| `programs/` | ChainHead Anchor program (`append_record`), LiteSVM tests |
| `fixtures/` | recorded market, position, and stats fixtures |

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
