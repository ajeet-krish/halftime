# Sideline Architecture

Last updated: 2026-12-01

## Overview

Fixture-first game-day cockpit for soccer prediction markets. One killer feature: match-grouped live PnL. React 19, TypeScript strict, Vite, app in `sideline/`.

## Data flow

`FixtureClient` (default, zero network) or future Jupiter live adapter -> `PredictionSource` interface -> domain engine (`groupPositions`, integer-cents money) -> React cockpit (`Topbar`, `MatchRail`, `PositionDrawer`, `DisclosureFooter`).

## Solana layer (Phase 3)

- SPL Memo provenance records on devnet; default over Anchor, which is an upside-only upgrade behind a hard timebox.
- Provenance core: canonical JSON, SHA-256 record hash, memo format `sideline:v1:{...}` with `priorHash` chain (genesis 64 zeros).
- Writer: dedicated devnet driver keypair via CLI script (single-writer pattern). Connected wallet is read-only; wallet-signed write is Option C, a gated stretch goal only.
- Verify: local recompute plus on-chain `getTransaction` byte-compare, with explorer links.

## Components (Phase 3 target)

| Path | Contents |
|------|----------|
| `src/data` | source contracts, `fixtureClient` |
| `src/domain` | `money`, `grouping` |
| `src/ui` | `Topbar`, `MatchRail`, `PositionDrawer`, `DisclosureFooter`, `WalletChip`, `VerifyCard` |
| `src/solana` | `config`, `provenance`, `verify`, `wallet` |
| `scripts/` | `record-provenance.ts` |
| `fixtures/` | recorded market and position fixtures |

## Tech decisions

- bigint integer cents (10000 = $1.00 scaled prices); no floats in money paths.
- `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet`; avoid deprecated `@solana/react-hooks` and Gill.
- Fixture-first because the Jupiter Prediction API needs an API key and blocks US IPs; soccer only (no NFL, no NBA official-data claims).
