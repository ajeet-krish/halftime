# Halftime: Your Home for Sports Prediction Markets

Prediction markets solved liquidity. They forgot match day. On a Saturday afternoon you hold six positions across three live matches, maybe on two venues, and no venue shows you the whole picture: each one shows its own slice, grouped by category, in pro-trader language. Meanwhile match stats live in a second window, scores in a third, and "who resolves this and how" is buried where nobody looks.

**Halftime is the centralized hub for sports prediction markets with comprehensive match stats.** One screen groups your positions under the matches you actually care about, puts the live score and your PnL side by side, and opens into a resolution panel that quotes the venue's own criteria verbatim and links to an on-chain record you can check yourself. Your home for all things sports: match stats, betting positions, futures, and discovery in one window, so you never need multiple tabs open again.

![Match Story expanded on Liverpool versus Brighton: cumulative xG chart, minute-by-minute events, possession and shots telemetry, held positions with live PnL, and the season table](screenshots/match-card-expanded.png)

**Demo video:** pending, Loom link goes here (pitch, 3 minutes)

**Live demo:** https://halftimesports.vercel.app (fixture mode, no wallet or API key needed; open "Verify record" in any position drawer to check the devnet provenance live)

## The product

Halftime is a read-only game-day cockpit built as a response to three gaps in the market, and as the consumer experience the Solana Foundation asked for.

**Kalshi** gives you event markets and a pro-oriented cross-market PnL view. The portfolio is grouped the way a trader thinks: by series, by category, by ticker. A fan holding six positions across three Saturday matches has to mentally reassemble that into "how am I doing on the 3pm slate?". Match stats, if you want them, live somewhere else entirely.

**Polymarket** is the deepest sports market venue on Solana, but the portfolio is a category list with thin tools. Discovery ignores what you already hold. The UI speaks pro: ticks, order books, category rails. On match day you still open a score site in another tab, a stats site in a third, and keep your Polymarket positions page in a fourth.

**Jupiter** aggregates venues and positions across them through the Prediction API, which is exactly the infrastructure layer a multi-venue fan needs. But Jupiter is plumbing, not a product: it does not group your positions under matches, it does not put the live score next to your PnL, it does not quote resolution criteria, and it does not give you match stats. Fans do not interact with an API; they interact with a screen on a Saturday afternoon.

Halftime sits on top of all three as the game-day layer they do not build:

| Layer | Owner |
|-------|-------|
| Order books, liquidity, settlement, KYC, geoblocking | Prediction market venues (Kalshi, Polymarket, and others) |
| Venue aggregation, cross-venue positions | Jupiter Prediction API |
| Match grouping, live PnL, match stats, resolution transparency, provenance | Halftime (this project) |

The positioning comes straight from the Solana Foundation Request for Startups: "Game-day mode for prediction markets" (Kyle Samani, Nov 9 2026). The ask is to "build a live game-day experience around the positions a fan already holds": a single view of those positions alongside the action, plus discovery that relates new markets to the fan's existing interests, as a polished experience built on top of trading and resolution infrastructure. Halftime is that experience. Prediction market primitives let teams concentrate on the experience around live events; fans managing many positions have a specific workflow that a general trading screen does not fully serve. We use existing onchain trading and resolution layers as the foundation, then focus the product on organizing positions and following live games:

- Show open positions across games in one readable live view.
- Connect market discovery to the games and positions a fan follows.
- Keep position status, outcomes, and exposure easy to understand.

Resolution trust is grounded in measured numbers: a 0.38% dispute rate (BullpenBrief, 143,286 Polymarket markets, Mar 2025 to Aug 2026) and a 13.9% flip rate among disputed markets (polym.uk, 432 disputes). Those numbers are why the drawer shows who resolves and how, with criteria quoted verbatim and an independent record where we logged the outcome.

Built as a read-only cockpit on Solana. Halftime is not a venue: it holds no funds, runs no order book, matches no orders, and never signs a trade for you. It is not advice, not a recommendation, and not a claim about returns. The judging demo runs on a synthetic fixture slate that the disclosure footer labels permanently, all provenance records are written on devnet with play money, and the wallet connection is display only.

## Feature breakdown

1. [Match rail cockpit](#match-rail-cockpit)
2. [Match cards with nested positions](#match-cards-with-nested-positions)
3. [Match Story: match stats in one panel](#match-story-match-stats-in-one-panel)
4. [Position drawer and on-chain verify](#position-drawer-and-on-chain-verify)
5. [Futures rail](#futures-rail)
6. [Live Board](#live-board)
7. [Discovery strip](#discovery-strip)
8. [Onboarding and honesty surfaces](#onboarding-and-honesty-surfaces)

### Match rail cockpit

Open the app and you land on one screen: a topbar with the logo, the Demo Slate and Live Board tabs, the wallet chip, and the slate PnL ticker, then a slate exposure line (total plus YES and NO split) above the score strip, then a card per match showing the competition, both teams, the score bug with clock, and your positions nested underneath. The six fixture positions group under exactly three match cards, and anything that cannot be matched to a live event lands in a visible "Unmatched" bucket rather than disappearing. This is the whole point of the product: the fan's mental model (matches) instead of the venue's data model (categories).

The slate PnL in the topbar is the sum of every nested position, recomputed from integer cents with bigint math, so no floating point error creeps into what you see. When a mark updates, the score and the PnL move together on the same screen.

![Full Demo Slate cockpit with sticky topbar, forecasts ticker, exposure line, match cards, futures rail, discovery strip, and disclosure footer](screenshots/demo-slate-fullpage.png)

### Match cards with nested positions

Each match card carries the score bug at the top, then the context rows: an implied probability bar with YES/NO percentages (tooltipped as implied from market price, not a prediction), a form row of the last five W/D/L cells for both teams, and a lines board with HOME, DRAW, AWAY and over/under prices titled "Venue prices, not predictions". The header also shows an exposure pill so you can see the money at risk on that match without opening anything. Below that, one row per position: side, size, entry, mark, and PnL in signed dollars (for example +$6.40). Rows are tappable and open the position drawer.

Positions never get dropped. The grouping engine assigns each position to a match by event id with a title fallback, and anything unmatched shows up in the explicit bucket with its own summary count.

![Three match cards with live score bugs, implied probability, form guides, venue lines, and nested position rows with PnL](screenshots/match-overview.png)

### Match Story: match stats in one panel

The "Match stats" button on any card expands a Match Story panel: a cumulative xG step chart with goal and chance events marked along it, a minute-by-minute events timeline, a team stats comparison, and a season block showing each side's record, goals, and season xG. On the Demo Slate the stats come from the fixture stats source and are labeled as modeled rather than live, in the same honesty spirit as the scores. On the Live Board the same panel pulls on-demand ESPN summary stats focused on pulled possession and shots.

This is where the "home for all things sports" claim is earned: you read the match, your positions, and the telemetry in one panel instead of juggling a stats site, a score app, and a venue tab.

![Match Story with cumulative xG chart, events timeline, possession and shots stats, held positions, and season table](screenshots/match-card-expanded.png)

### Position drawer and on-chain verify

Tap a position row and the drawer opens with "What you are betting on": the market question, the market type, when it resolves, and the max payout, stated before any money detail. Then comes the money detail (entry, mark, PnL in cents) and the trust detail: a resolution authority chip naming who settles the market, the venue's resolution criteria quoted verbatim with no paraphrasing or spin, and a dispute badge when one exists. This is the second wow moment: roughly 1 in 8 disputed Polymarket markets ends with a different outcome than the disputed proposal, so "who decides and how" is not pedantry, it is the question the fan never gets answered in the venue UI.

Where a provenance record exists, the drawer links it and offers one-click verify. The verify card runs both records in front of you: six SPL Memo checks (local SHA-256 re-derivation, byte-compared `getTransaction` fetch, chain link to genesis) plus four Anchor `ChainHead` PDA checks (account exists, append count, chain head hash, expected authority). Live on devnet that is ten PASS lines with Solana explorer links. Trust comes from reproducibility, not assertion: nothing is hard-coded as "verified", and if any single line fails, the card shows FAIL with the reason. Halftime quotes criteria, it does not interpret them, and it never claims an outcome the venue has not settled.

![Position drawer with "What you are betting on", side and size, unrealized PnL, resolution authority, dispute status, and venue criteria quoted verbatim](screenshots/position-details.png)

### Futures rail

Tournament positions do not belong to a single match, so they get their own rail below the match cards: one card per tournament (Champions League, Golden Boot) with an exposure pill per tournament showing the money at risk at current marks. Rows open the same position drawer as match positions, with resolution rules quoted verbatim and a one-click provenance verify.

![Futures and tournament markets rail with Golden Boot and Champions League exposure pills](screenshots/futures-overview.png)

![Expanded futures position: resolution rules, implied probability, held side, entry and mark, exposure, unrealized PnL, and provenance verify](screenshots/futures-expanded.png)

### Live Board

Toggle to Live Board in the topbar for today's ESPN soccer fixtures across the Premier League, Champions League, La Liga, Serie A, and Bundesliga, paired with active Polymarket Gamma soccer markets and direct event deep links. Expand any match for on-demand possession and shots telemetry, the events timeline, implied probability from the lead market, and the season table. Feed health pills in the SearchFilterBar report the real status of Helius RPC, Helius WS, ESPN, Polymarket, and Jupiter so you always know which numbers are live and which are fixture.

![Live Board expanded match: Spurs versus Arsenal with ESPN possession and shots stats, events timeline, Polymarket markets, and season table](screenshots/live-match-market.png)

### Discovery strip

Below the rail, "Suggested because of your positions" lists markets connected to what you already hold, ranked held match, then held team, then held tournament, with the ranking order and the "no link, no suggestion" rule disclosed in a note under the strip. Cold markets are never shown. It is display only: no advice, no trade execution, just a disclosed rationale and a venue deep link.

![Discovery strip with three suggested markets, disclosed ranking, and venue deep links](screenshots/suggested-positions.png)

![Expanded suggestion with "Why suggested" rationale, implied YES/NO, venue market detail, and Polymarket deep link](screenshots/suggested-expanded.png)

### Onboarding and honesty surfaces

Cross-venue onboarding never requires a wallet extension: the topbar wallet chip connects in read-only mode or accepts a pasted public key (display only, never a signature). `ImportPositionsPanel` accepts a Polymarket address lookup or CSV upload/paste; `ManualEntryForm` adds a position held elsewhere, labeled unverified and kept in this session only. The fixture slate replays deterministically over ten ticks (Arsenal goal at 71 minutes), and `?static=1` freezes it for tests. A permanent disclosure footer carries the data source label, the play-money notice, the soccer-only scope, and the plain statement that Halftime is not a venue and not advice. The judging demo runs on the synthetic slate with zero network calls; live mode is a bonus with automatic fixture fallback, never a demo dependency.

## Use of Solana

Halftime is built on Solana because the match-day state is already there: venue positions, outcome tokens, marks, and settlements live in on-chain accounts, one wallet spans venues through the Jupiter aggregation layer, and a verifiable record is cheap enough to keep for every resolution you care about.

What goes on chain in this build is a provenance record, written as an SPL Memo on devnet. Each record carries the market id, outcome, source, timestamp, and the hash of the previous record. Records are canonicalized to JSON, hashed with SHA-256, and chained back to a genesis value of 64 zeros, so altering any past record breaks every hash after it. A dedicated devnet driver keypair writes records through the `npm run record` script (the connected wallet stays read-only, which is the single-writer pattern), and the app verifies rather than trusts: it recomputes the hash locally, refetches the raw transaction bytes with `getTransaction`, compares them byte for byte, checks the chain link, and hands you the explorer URL.

The second record is an Anchor program on devnet: program `3C8fSj3r2PsrNs7c62LkypaWrSc5qBJ4EkPVgoDGJoWF` stores the chain head in PDA `7WNfVZzFASUChmhvYr61RdvDafe3xRercccXwYEEhQku`, written by [this append transaction](https://explorer.solana.com/tx/2X4ArwFpdo2f3GGA86VM5dEBfhQsAHdoLLoF5mm7mL3kSzFhaVyG7LHcZ93MFbKnzD19BmHLEwabJmPmVmUJLiZX?cluster=devnet). The drawer's verify runs both records together: six memo checks plus four Anchor checks, ten PASS live, plus the "Anchor chain head (from proof file)" line. Memo remains primary; the Anchor account must agree with the memo record or one of its four checks fails.

A real devnet memo record exists and is viewable at [this transaction](https://explorer.solana.com/tx/3JzDLbdtnddFGefar6Sc8jch6oGJyeB5WC5DAfjGKgcFyXUMGAaXXtwYcxq6ShGy7tscRhtJcBUMWzxFXFEpTVeH?cluster=devnet) (signature `3JzDLbdtnddFGefar6Sc8jch6oGJyeB5WC5DAfjGKgcFyXUMGAaXXtwYcxq6ShGy7tscRhtJcBUMWzxFXFEpTVeH`). Honest limits: this is devnet play money, the record stores a resolution log and not a market, Halftime does not settle anything itself, and the wallet connection is display only (no signing, no custody).

## Quick start

| Command | What it does |
|---------|--------------|
| `npm install` | Install dependencies |
| `npm run dev` | Start the local dev server |
| `npm test` | Run the Vitest suite (21 test files in `src/`) |
| `cargo test` | Run the 3 Rust LiteSVM tests for `programs/resolution_record` |
| `npm run build` | Production build |
| `npm run record` | Write a devnet provenance record (needs devnet SOL in `scripts/driver-keypair.json`, keypair gitignored) |

Run from the `halftime/` directory. Append `?static=1` to the URL to freeze the live replay (used by tests and screenshots). The judge demo script (3 to 5 minutes) is PLAN.md section 6.

## Tests

21 Vitest test files across `src/data`, `src/domain`, `src/solana`, and `src/ui`, plus 3 Rust LiteSVM tests (`cargo test` from `halftime/`): the money engine (hand-computed PnL in integer cents, truncation in both directions, signed dollar formatting, parse rejection of floats and exponents, exposure and max payout), the grouping engine (six positions into exactly three match groups, the Unmatched bucket for null or unknown match ids, futures tournament buckets, kickoff ordering, input immutability, and a summary invariant that every position appears exactly once), fixture loading and fixture stats (slate shape, cumulative xG conservation, season records, venue lines, copy isolation), live adapters and imports (`liveClient`, `espnStatsClient`, `espnBoard`, `polymarketDiscovery`, `polymarketPositions`, `csvImport`, `useLivePolling`), the Solana layer (`provenance`, `verify`, `anchorRecord`, `config`, `heliusWs`, plus 3 Rust LiteSVM tests in `programs/resolution_record/tests/chain_test.rs`), discovery (rationale order, cold markets never suggested), exposure (slate total, YES/NO split, per-match buckets), the replay fold (cumulative events, final hold, copy isolation, hand-checked PnL deltas), and UI components (`XgChart`, `MatchEvents`). No float enters any money path, proven by test.

## Project architecture

- Stack: React 19, TypeScript strict, Vite, Vitest, `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet` (deprecated `@solana/react-hooks` and Gill avoided).
- `PredictionSource` adapter boundary: fixture replay (default, zero network) or Jupiter Prediction API (live, with automatic fixture fallback and permanent footer disclosure).
- `halftime/api`: Vercel serverless read-only proxies (`rpc.ts`, `prediction.ts`, `polymarket.ts`, `polymarket-positions.ts`)
- `halftime/src/data`: `source.ts`, `fixtureClient.ts`, `liveClient.ts`, `statsSource.ts`, `fixtureStatsClient.ts`, `espnBoard.ts`, `espnStatsClient.ts`, `polymarketDiscovery.ts`, `polymarketPositions.ts`, `csvImport.ts`, `useLivePolling.ts`
- `halftime/src/domain`: `money.ts`, `grouping.ts`, `discovery.ts`, `exposure.ts`, `replay.ts`
- `halftime/src/ui`: `Topbar`, `SearchFilterBar`, `FeedStatusBar`, `ForecastsTicker`, `MatchRail`, `LiveSoccerBoard`, `MatchStory`, `MatchEvents`, `XgChart`, `FuturesRail`, `DiscoveryStrip`, `OnChainHoldings`, `ImportPositionsPanel`, `ManualEntryForm`, `PositionDrawer`, `VerifyCard`, `WalletChip`, `ToastStack`, `GlassCursor`, `DisclosureFooter`
- `halftime/src/solana`: `config.ts`, `provenance.ts`, `verify.ts`, `anchorRecord.ts`, `wallet.tsx`, `heliusPositions.ts`, `heliusWs.ts`
- `halftime/programs/resolution_record`: Anchor `ChainHead` provenance program and LiteSVM tests
- `halftime/scripts`: `record-provenance.ts` (devnet driver), `append-anchor-record.ts` (Anchor appender), `capture-fullpage.mjs`, `capture-screenshots.mjs`, `test-site.mjs`
- `halftime/fixtures`: synthetic slate, stats, discovery catalog, provenance proof, anchor proof
- `docs`: `architecture.md`, `decisions.md`, `research.md`, `reviews.md`, `tests.md`, `video-guide.md`

## Honest disclosures

- Fixture data: the demo runs a synthetic Saturday soccer slate, labeled "fixture data" permanently in the disclosure footer on every screen. Live mode is a bonus, not a dependency.
- Soccer only. No NFL (current data agreements exclude prediction-market use), no NBA official-data claims, no claim of official league data anywhere.
- Dispute statistics: 0.38% dispute rate (BullpenBrief, 143,286 Polymarket markets) and 13.9% flip rate among disputed markets (polym.uk, 432 disputes). The older "33.5% flip" figure was not reproduced and is not used.
- Devnet play money throughout. Read-only wallet, Halftime never signs a trade.
- Not a venue, not custody, not compliance, not investment advice, not a betting recommendation, not available where prohibited. No claims about returns.

## Made for Solana Perps and Prediction Markets Hackathon 2026

Built Dec 1 to 7, 2026. Main track. Fixture-first, devnet only, play money. Aligned with the Solana Foundation Request for Startups "Game-day mode for prediction markets".
