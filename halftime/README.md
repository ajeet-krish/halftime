# Halftime: Game-Day Tracker for Soccer Prediction Markets

**Live demo: https://halftime-kris-74da.vercel.app** (fixture mode, no wallet or API key needed; open "Verify record" in any position drawer to check the devnet provenance live)

**The game-day cockpit for soccer prediction markets: one screen, grouped by match, with live PnL in exact cents and a "who resolves this and how" panel you can verify on chain.**

Halftime is a read-only dashboard for the multi-match fan. On a Saturday afternoon you hold six open positions across three live matches, maybe on two venues, and no venue shows you the whole picture: each one shows its own slice, grouped by category, in pro-trader language. Halftime regroups everything under the matches you actually care about, puts the live score and your PnL on the same screen, and opens into a resolution panel that quotes the venue's own criteria verbatim and links to an on-chain record you can check yourself. It is for fans who think in matches, not tickers.

What Halftime is not matters just as much. Halftime is not a venue: it holds no funds, runs no order book, matches no orders, and never signs a trade for you. It is not advice, not a recommendation, and not a claim about returns. The judging demo runs on a synthetic fixture slate with a visible badge, all provenance records are written on devnet with play money, and the wallet connection is display only.

## Screenshots

![Halftime cockpit overview with three match cards and the slate PnL ticker](screenshots/01-cockpit-overview.png)

![Match card with the live score bug and three nested position rows showing PnL](screenshots/02-match-card.png)

![Position drawer open with PnL detail, resolution authority chip, verbatim criteria quote, and dispute badge](screenshots/03-position-drawer.png)

![On-chain verify card showing a PASS check ledger and a Solana explorer link](screenshots/04-verify-card.png)

![Wallet chip in the topbar showing a truncated address with the paste-a-public-key fallback](screenshots/05-wallet-chip.png)

![Disclosure footer with data source labels, fixture notice, and play money disclosure](screenshots/06-disclosure-footer.png)

![Topbar fixture badge indicating the demo is running on recorded data](screenshots/07-fixture-badge.png)

## Primary Features

1. **Match-grouped live PnL**: every position nested under the match it belongs to, with PnL recomputed in exact cents and moving as the score moves.
2. **Resolution transparency**: each position drawer shows who resolves the market, the venue's criteria quoted verbatim, a dispute badge, and a one-click on-chain verify.
3. **Read-only wallet display**: connect a wallet or paste any public key to see positions, with zero signing and a visible play-money label.
4. **Fixture-first demo mode**: a synthetic Saturday slate (3 matches, 6 positions) that runs with zero network calls and is labeled in the UI.

## Demo video

Demo video pending: Loom link goes here (pitch, 3 minutes)

![Halftime demo video thumbnail](screenshots/demo-thumbnail.png)

## Full Feature breakdown

### Match rail cockpit

Open the app and you land on one screen: a topbar with the slate PnL ticker, then a card per match showing the competition, both teams, the score bug with clock, and your positions nested underneath. The six fixture positions group under exactly three match cards, and anything that cannot be matched to a live event lands in a visible "Unmatched" bucket rather than disappearing. This is the whole point of the product: the fan's mental model (matches) instead of the venue's data model (categories).

The slate PnL in the topbar is the sum of every nested position, recomputed from integer cents with bigint math, so no floating point error creeps into what you see. When a mark updates, the score and the PnL move together on the same screen.

![Match rail with three match cards, six nested positions, and slate PnL ticker](screenshots/01-cockpit-overview.png)

### Match card with nested positions

Each match card carries the score bug at the top and one row per position: side, size, entry, mark, and PnL in signed dollars (for example +$6.40). Rows are tappable and open the position drawer. If a match goes stale or resolves mid-session, the card labels it honestly instead of inventing a score.

Positions never get dropped. The grouping engine assigns each position to a match by event id with a title fallback, and anything unmatched shows up in the explicit bucket with its own summary count.

![Match card with score bug and nested position rows](screenshots/02-match-card.png)

### Position drawer: resolution transparency

Tap a position row and the drawer shows the money detail (entry, mark, PnL in cents) plus the trust detail: a resolution authority chip naming who settles the market, the venue's resolution criteria quoted verbatim with no paraphrasing or spin, and a dispute badge when one exists. This is the second wow moment: roughly 1 in 8 disputed Polymarket markets ends with a different outcome than the disputed proposal, so "who decides and how" is not pedantry, it is the question the fan never gets answered in the venue UI.

Where a provenance record exists, the drawer links it and offers one-click verify. Halftime quotes criteria, it does not interpret them, and it never claims an outcome the venue has not settled.

![Position drawer with PnL detail, authority chip, verbatim criteria, and dispute badge](screenshots/03-position-drawer.png)

### On-chain verify card

The verify card runs the check in front of you and shows a PASS/FAIL ledger: canonical JSON re-derives to the expected SHA-256 hash locally, the same bytes are fetched from chain with `getTransaction` and byte-compared, and the chain link (this record's `priorHash` equals the previous record's hash, genesis is 64 zeros) is confirmed. Each line shows its own result, and the card ends with a Solana explorer link so you can open the raw transaction yourself.

Trust comes from reproducibility, not assertion: nothing is hard-coded as "verified". If any single line fails, the card shows FAIL with the reason.

![Verify card with PASS ledger and explorer link](screenshots/04-verify-card.png)

### Wallet chip and paste fallback

The topbar wallet chip connects a wallet in read-only mode or accepts a pasted public key, then displays a truncated address so you can see which account you are inspecting. The app never requests a signature and never constructs a trade. If no wallet extension is present (a common judge laptop situation), the paste-a-public-key fallback still shows the full cockpit.

![Wallet chip with truncated address and paste fallback](screenshots/05-wallet-chip.png)

### Disclosure footer

A footer is always on screen with the data source label (fixture or live), the play-money notice, the soccer-only data rights scope, and the plain statement that Halftime is not a venue and not advice. It is deliberately boring and deliberately permanent.

![Disclosure footer with honesty signals](screenshots/06-disclosure-footer.png)

### Fixture badge

The judging demo runs on a synthetic Saturday slate (3 matches, 6 positions, one resolved market) with zero network calls, so it works on a hostile conference network. The topbar carries a visible "fixture data" badge whenever fixtures are active, and live mode (Jupiter Prediction API, which needs an API key and blocks US IPs) is a bonus with automatic fallback, never a demo dependency.

![Topbar fixture badge](screenshots/07-fixture-badge.png)

## Use of Solana

Halftime is built on Solana because the match-day state is already there: venue positions, outcome tokens, marks, and settlements live in on-chain accounts, one wallet spans venues through the Jupiter aggregation layer, and a verifiable record is cheap enough to keep for every resolution you care about.

What goes on chain in this build is a provenance record, written as an SPL Memo on devnet. Each record carries the market id, outcome, source, timestamp, and the hash of the previous record. Records are canonicalized to JSON, hashed with SHA-256, and chained back to a genesis value of 64 zeros, so altering any past record breaks every hash after it. A dedicated devnet driver keypair writes records through the `npm run record` script (the connected wallet stays read-only, which is the single-writer pattern), and the app verifies rather than trusts: it recomputes the hash locally, refetches the raw transaction bytes with `getTransaction`, compares them byte for byte, checks the chain link, and hands you the explorer URL.

A real devnet record exists and is viewable at [this transaction](https://explorer.solana.com/tx/3JzDLbdtnddFGefar6Sc8jch6oGJyeB5WC5DAfjGKgcFyXUMGAaXXtwYcxq6ShGy7tscRhtJcBUMWzxFXFEpTVeH?cluster=devnet) (signature `3JzDLbdtnddFGefar6Sc8jch6oGJyeB5WC5DAfjGKgcFyXUMGAaXXtwYcxq6ShGy7tscRhtJcBUMWzxFXFEpTVeH`). Honest limits: this is devnet play money, the record stores a resolution log and not a market, Halftime does not settle anything itself, and the wallet connection is display only (no signing, no custody).

## Use of prediction markets

Prediction market venues (Polymarket, Kalshi, and others) own the hard parts: order books, liquidity, settlement, KYC, and geoblocking. The Jupiter Prediction API aggregates venues and positions across them. Halftime sits on top as the cockpit layer: match grouping, live PnL, resolution transparency, and the on chain provenance record. Ours versus theirs, in one table:

| Layer | Owner |
|-------|-------|
| Order books, liquidity, settlement, KYC, geoblocking | Prediction market venues |
| Venue aggregation, cross-venue positions | Jupiter Prediction API |
| Match grouping, live PnL, resolution transparency, provenance | Halftime (this project) |

Halftime's relation to resolution trust is grounded in measured numbers: a 0.38% dispute rate (BullpenBrief, 143,286 Polymarket markets, Mar 2025 to Aug 2026) and a 13.9% flip rate among disputed markets (polym.uk, 432 disputes). Those numbers are why the drawer shows who resolves and how, with criteria quoted verbatim and an independent record where we logged the outcome.

## Quick start

| Command | What it does |
|---------|--------------|
| `npm install` | Install dependencies |
| `npm run dev` | Start the local dev server |
| `npm test` | Run the 41 Vitest tests |
| `npm run build` | Production build |
| `npm run record` | Write a devnet provenance record (needs devnet SOL in `scripts/driver-keypair.json`, keypair gitignored) |

Run from the `halftime/` directory. The judge demo script (3 to 5 minutes) is PLAN.md section 6.

## Tests

41 Vitest tests across three suites, all passing: the money engine (hand-computed PnL in integer cents, truncation in both directions, signed dollar formatting, parse rejection of floats and exponents, exposure and max payout), the grouping engine (six positions into exactly three match groups, the Unmatched bucket for null or unknown match ids, kickoff ordering, input immutability, and a summary invariant that every position appears exactly once), and the provenance module (canonical JSON pinning, SHA-256 determinism and sensitivity, memo encode/decode round trip with six rejection cases, chain link match and genesis, exact explorer URL). No float enters any money path, proven by test.

## Project architecture

- Stack: React 19, TypeScript strict, Vite, Vitest, `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet` (deprecated `@solana/react-hooks` and Gill avoided).
- `PredictionSource` adapter boundary: fixture replay (default, zero network) or Jupiter Prediction API (live, with automatic fixture fallback and a visible badge).
- `halftime/src/data`: source contracts, fixture client
- `halftime/src/domain`: integer-cents money engine, match grouping
- `halftime/src/ui`: Topbar, MatchRail, PositionDrawer, WalletChip, VerifyCard, DisclosureFooter
- `halftime/src/solana`: config, provenance (hash chain), verify, wallet
- `halftime/scripts`: record-provenance.ts (devnet driver)
- `halftime/fixtures`: synthetic slate plus provenance proof
- `docs`: architecture, decisions, research, reviews, tests

## Honest disclosures

- Fixture data: the demo runs a synthetic Saturday soccer slate, labeled "fixture data" in the UI whenever active. Live mode is a bonus, not a dependency.
- Soccer only. No NFL (current data agreements exclude prediction-market use), no NBA official-data claims, no claim of official league data anywhere.
- Dispute statistics: 0.38% dispute rate (BullpenBrief, 143,286 Polymarket markets) and 13.9% flip rate among disputed markets (polym.uk, 432 disputes). The older "33.5% flip" figure was not reproduced and is not used.
- Devnet play money throughout. Read-only wallet, Halftime never signs a trade.
- Not a venue, not custody, not compliance, not investment advice, not a betting recommendation, not available where prohibited. No claims about returns.

## Made for Solana Perps and Prediction Markets Hackathon 2026

Built Dec 1 to 3, 2026. Main track. Fixture-first, devnet only, play money.
