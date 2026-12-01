# Sideline

A match-grouped live PnL cockpit for soccer prediction markets: one screen groups your open positions by match, shows live score and PnL in exact cents, and discloses who resolves each market and how.

## What it is (and is not)

- **Is:** a read-only cockpit that displays positions, live scores, and resolution criteria. Fixture-first demo, devnet play money.
- **Is not:** a venue, a matching engine, a custodian, a licensed data product, or investment/betting advice. Sideline never signs user trades.

## The one feature

Match-grouped live PnL: positions nested under the match they belong to (including an explicit Unmatched bucket), with PnL recomputed in integer cents from entry and mark prices. One wow moment: a goal moves the score and the PnL together on one screen.

## Why Solana

- Positions, marks, and settlements are already on-chain state; one wallet spans venues.
- An SPL Memo provenance record (who resolved what, with a hash chain) costs a fraction of a cent to write and is verifiable in one click with an explorer link.
- Sharing a position deep-links via Actions/Blinks (future; not in this build).

## Architecture (short)

- React 19 + TypeScript strict + Vite (`sideline/`).
- `PredictionSource` adapter interface: fixture replay (default, zero network) or Jupiter Prediction API (live, requires an API key, blocks US IPs, so fixture is the judging default).
- Domain engine: bigint integer cents (no floats in money paths), scaled integer prices (10000 = $1.00), match grouping with an Unmatched bucket.
- Solana layer: `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet` (read-only wallet display), SPL Memo provenance on devnet (driver keypair script writes; UI verifies via local hash recompute plus on-chain `getTransaction` compare).

## Ours versus theirs (honest table)

| Layer | Owner |
|-------|-------|
| Order books, liquidity, settlement, KYC, geoblocking | Prediction market venues (Polymarket, Kalshi, etc.) |
| Venue aggregation, cross-venue positions | Jupiter Prediction API |
| Match grouping, live PnL cockpit, resolution transparency, provenance record | Sideline (this project) |

## Data and honesty disclosures

- Fixture data: synthetic Saturday soccer slate, labeled in the UI whenever active.
- Soccer only. No NFL (data rights exclude prediction-market use), no NBA official-data claims.
- Dispute statistics used in copy: 0.38% dispute rate (BullpenBrief, 143,286 Polymarket markets Mar 2025 to Aug 2026), 13.9% flip rate among disputed (polym.uk, 432 disputes). The older "33.5% flip" figure was not reproduced and is not used.
- Devnet play money. Not investment advice, not a betting recommendation, not available where prohibited.

## Quick start

```bash
cd sideline
npm install
npm run dev        # local dev server
npm test           # 41 tests (money, grouping, provenance)
npm run build      # production build
npm run record     # write a devnet provenance record (needs devnet SOL in scripts/driver-keypair.json; keypair is gitignored)
```

## Demo script (3 to 5 minutes)

See PLAN.md section 6 for the full script. Summary: three live matches, six positions, a goal event moves score and PnL (wow 1), the drawer shows resolution authority and verbatim criteria with one-click verify (wow 2), honest disclosures throughout.

## Project map

- `sideline/src/data`: contracts, fixture client
- `sideline/src/domain`: money engine, grouping
- `sideline/src/ui`: Topbar, MatchRail, PositionDrawer, WalletChip, VerifyCard, DisclosureFooter
- `sideline/src/solana`: config, provenance (hash chain), verify, wallet
- `sideline/scripts`: record-provenance.ts (devnet driver)
- `sideline/fixtures`: synthetic slate plus provenance proof
- `docs`: architecture, decisions, research, reviews, tests

## Hackathon

Solana Foundation Perps and Prediction Markets hackathon. Main track. Built Dec 1 to 3, 2026.
