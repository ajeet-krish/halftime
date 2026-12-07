# Halftime: Your Home for Sports Prediction Markets

**Live demo: https://halftimesports.vercel.app** (fixture mode, no wallet or API key needed; open "Verify record" in any position drawer to check the devnet provenance live)

Prediction markets solved liquidity. They forgot match day. On a Saturday afternoon you hold six positions across three live matches, maybe on two venues, and no venue shows you the whole picture: each one shows its own slice, grouped by category, in pro-trader language. Meanwhile match stats live in a second window, scores in a third, and "who resolves this and how" is buried where nobody looks.

Halftime is the centralized hub for sports prediction markets with comprehensive match stats. One screen groups your positions under the matches you actually care about, puts the live score and your PnL side by side, and opens into a resolution panel that quotes the venue's own criteria verbatim and links to an on-chain record you can check yourself. It is your home for all things sports: match stats, betting positions, futures, and discovery in one window, so you never need multiple tabs open again.

Built as a read-only game-day cockpit on Solana. Halftime is not a venue: it holds no funds, runs no order book, matches no orders, and never signs a trade for you. It is not advice, not a recommendation, and not a claim about returns. The judging demo runs on a synthetic fixture slate that the disclosure footer labels permanently, all provenance records are written on devnet with play money, and the wallet connection is display only.

## Screenshots

![Full Demo Slate cockpit: sticky topbar with Slate PnL, weekly forecasts ticker, exposure line, three match cards with nested positions, futures rail, rules-based discovery, and the permanent disclosure footer](screenshots/demo-slate-fullpage.png)

![Full Live Board: today's ESPN soccer fixtures across Champions League, Premier League, Bundesliga, Serie A, and La Liga, paired with live Polymarket markets and deep links](screenshots/live-board-fullpage.png)

![Match rail with three match cards, six nested positions, live score bugs, and slate PnL recomputed in exact cents](screenshots/match-overview.png)

![Match Story expanded: cumulative xG step chart, minute-by-minute events timeline, possession and shots telemetry, held positions, and the season table](screenshots/match-card-expanded.png)

![Position drawer with "What you are betting on", PnL in exact cents, resolution authority, dispute status, and venue criteria quoted verbatim](screenshots/position-details.png)

![Futures and tournament markets rail with Golden Boot and Champions League exposure pills](screenshots/futures-overview.png)

![Expanded futures position: resolution rules quoted verbatim, implied probability, held side, entry and mark, exposure, unrealized PnL, and one-click provenance verify](screenshots/futures-expanded.png)

![Discovery strip: markets suggested because of your positions, with disclosed ranking and direct venue deep links](screenshots/suggested-positions.png)

![Expanded suggestion with "Why suggested" rationale, implied YES/NO, venue market detail, and Polymarket deep link](screenshots/suggested-expanded.png)

![Live Board expanded match: Spurs versus Arsenal with ESPN live stats (possession, shots, corners, fouls), Polymarket markets, and the season table](screenshots/live-match-market.png)

## Primary Features

1. **Match-grouped live PnL**: every position nested under the match it belongs to, with PnL recomputed in exact cents and moving as the score and marks move.
2. **Dual view mode (Demo Slate + Live Board)**: toggle in the topbar between the deterministic Demo Slate (10-tick live replay with Arsenal 71' goal) and the Live Board (today's ESPN soccer matches paired with live Polymarket Gamma markets, direct event links, and on-demand ESPN summary stats focused on pulled possession and shots).
3. **Comprehensive match stats in one place**: Match Story deep dive with cumulative xG, events timeline, team stats, and season form on Demo Slate; pulled possession and shots telemetry on Live Board. No second window for scores or stats.
4. **Liquid Glass 3-column bento cockpit**: View Transition card expansion, sticky topbar with pinned game summary score strip, `SearchFilterBar` (search, league pills, live-only filter, and live feed health pills for Helius RPC, Helius WS, ESPN, Polymarket, and Jupiter), `ForecastsTicker`, `ToastStack`, and `GlassCursor`.
5. **Card market context**: a form guide (last five W/D/L cells), a venue lines board (HOME, DRAW, AWAY plus over/under) labeled "Venue prices, not predictions", and an implied probability bar labeled "Implied probability from market price, not a prediction".
6. **Exposure everywhere**: a slate exposure line (total plus YES and NO split) above the score strip, an exposure pill per match card, and a Polymarket-style Liquid Glass `FuturesRail` with expandable YES/NO views and per-tournament exposure.
7. **Resolution transparency and double on-chain verify**: each position drawer opens with "What you are betting on" (question, market type, resolves when, max payout), verbatim venue criteria, a dispute badge, and one-click verify running six SPL Memo checks plus four Anchor `ChainHead` PDA checks (ten PASS lines live on devnet with Explorer links).
8. **Rules-based discovery and cross-venue onboarding**: Liquid Glass `DiscoveryStrip` with disclosed ranking (held match, then team, then tournament), read-only Solana wallet connect / paste fallback with Helius devnet SPL token scan (`OnChainHoldings`) and WebSocket watcher (`heliusWs`), `ImportPositionsPanel` (Polymarket EVM lookup and CSV upload/paste), and session-only `ManualEntryForm` labeled unverified.
9. **Allowlisted read-only Vercel API proxies**: `api/rpc.ts`, `api/prediction.ts`, `api/polymarket.ts`, and `api/polymarket-positions.ts` keep API keys server-side and enforce read-only access.

## Demo video

Demo video pending: Loom link goes here (pitch, 3 minutes)

## The gaps we close

Sports prediction markets have real volume and real fans, but the fan experience is fragmented across three layers that were each built for someone else.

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

## Full Feature breakdown

Everything below describes the shipped site.

### Match rail cockpit

Open the app and you land on one screen: a topbar with the logo, the Demo Slate and Live Board tabs, the wallet chip, and the slate PnL ticker, then a slate exposure line (total plus YES and NO split) above the score strip, then a card per match showing the competition, both teams, the score bug with clock, and your positions nested underneath. The six fixture positions group under exactly three match cards, and anything that cannot be matched to a live event lands in a visible "Unmatched" bucket rather than disappearing. This is the whole point of the product: the fan's mental model (matches) instead of the venue's data model (categories).

The slate PnL in the topbar is the sum of every nested position, recomputed from integer cents with bigint math, so no floating point error creeps into what you see. When a mark updates, the score and the PnL move together on the same screen.

![Full Demo Slate cockpit with match cards, nested positions, and slate PnL ticker](screenshots/demo-slate-fullpage.png)

### Match card with nested positions

Each match card carries the score bug at the top, then the context rows: an implied probability bar with YES/NO percentages (tooltipped as implied from market price, not a prediction), a form row of the last five W/D/L cells for both teams, and a lines board with HOME, DRAW, AWAY and over/under prices titled "Venue prices, not predictions". The header also shows an exposure pill so you can see the money at risk on that match without opening anything. Below that, one row per position: side, size, entry, mark, and PnL in signed dollars (for example +$6.40). Rows are tappable and open the position drawer.

Positions never get dropped. The grouping engine assigns each position to a match by event id with a title fallback, and anything unmatched shows up in the explicit bucket with its own summary count.

![Match rail with score bugs and nested position rows](screenshots/match-overview.png)

### Match Story: comprehensive match stats without a second window

The "Match stats" button on any card expands a Match Story panel: a cumulative xG step chart with goal and chance events marked along it, a minute-by-minute events timeline, a team stats comparison, and a season block showing each side's record, goals, and season xG. On the Demo Slate the stats come from the fixture stats source and are labeled as modeled rather than live, in the same honesty spirit as the scores. On the Live Board the same panel pulls on-demand ESPN summary stats focused on pulled possession and shots.

This is where the "home for all things sports" claim is earned: you read the match, your positions, and the telemetry in one panel instead of juggling a stats site, a score app, and a venue tab.

![Match Story with xG chart, events timeline, stats, held positions, and season table](screenshots/match-card-expanded.png)

### Position drawer: resolution transparency

Tap a position row and the drawer opens with "What you are betting on": the market question, the market type, when it resolves, and the max payout, stated before any money detail. Then comes the money detail (entry, mark, PnL in cents) and the trust detail: a resolution authority chip naming who settles the market, the venue's resolution criteria quoted verbatim with no paraphrasing or spin, and a dispute badge when one exists. This is the second wow moment: roughly 1 in 8 disputed Polymarket markets ends with a different outcome than the disputed proposal, so "who decides and how" is not pedantry, it is the question the fan never gets answered in the venue UI.

Where a provenance record exists, the drawer links it and offers one-click verify. Halftime quotes criteria, it does not interpret them, and it never claims an outcome the venue has not settled.

![Position drawer with PnL detail, authority chip, verbatim criteria, and dispute badge](screenshots/position-details.png)

### On-chain verify card: double verify

The verify card runs both records in front of you. The memo record gets six checks: the canonical JSON re-derives to the expected SHA-256 hash locally, the same bytes are fetched from chain with `getTransaction` and byte-compared, and the chain link (this record's `priorHash` equals the previous record's hash, genesis is 64 zeros) is confirmed. The Anchor second record then gets four checks against the chain head account: the account exists, the append count is recorded, the chain head hash matches the memo record, and the authority is the expected one. Live on devnet that is ten PASS lines, plus the line "Anchor chain head (from proof file)" showing the count and PDA, and it ends with Solana explorer links so you can open the raw transactions yourself.

Trust comes from reproducibility, not assertion: nothing is hard-coded as "verified". If any single line fails, the card shows FAIL with the reason. Memo remains primary; the Anchor account is the second record that must agree with it.

### Futures rail

Tournament positions do not belong to a single match, so they get their own rail below the match cards: one card per tournament (Champions League, Golden Boot) with an exposure pill per tournament showing the money at risk at current marks. Rows open the same position drawer as match positions, with resolution rules quoted verbatim and a one-click provenance verify.

![Futures and tournament markets rail](screenshots/futures-overview.png)

![Expanded futures position with resolution rules and provenance verify](screenshots/futures-expanded.png)

### Live Board: today's fixtures, live stats, venue markets

Toggle to Live Board in the topbar for today's ESPN soccer fixtures across the Premier League, Champions League, La Liga, Serie A, and Bundesliga, paired with active Polymarket Gamma soccer markets and direct event deep links. Expand any match for on-demand possession and shots telemetry, the events timeline, implied probability from the lead market, and the season table. Feed health pills in the SearchFilterBar report the real status of Helius RPC, Helius WS, ESPN, Polymarket, and Jupiter so you always know which numbers are live and which are fixture.

![Full Live Board with ESPN fixtures across five leagues](screenshots/live-board-fullpage.png)

![Live Board expanded match with ESPN stats and Polymarket markets](screenshots/live-match-market.png)

### Discovery strip

Below the rail, "Suggested because of your positions" lists markets connected to what you already hold, ranked held match, then held team, then held tournament, with the ranking order and the "no link, no suggestion" rule disclosed in a note under the strip. Cold markets are never shown. It is display only: no advice, no trade execution, just a disclosed rationale and a venue deep link.

![Discovery strip with disclosed ranking](screenshots/suggested-positions.png)

![Expanded suggestion with rationale and venue market detail](screenshots/suggested-expanded.png)

### Manual entry and import

A tertiary form lets you add a position you hold elsewhere so the cockpit shows your full picture. Every field it produces is labeled unverified, the resolution authority reads "Manual entry (unverified)", and entries stay in this session only: refresh and they are gone. `ImportPositionsPanel` accepts a Polymarket address lookup or CSV upload/paste. Nothing is written to chain and nothing is signed.

### Live fixture replay

The fixture slate replays deterministically: over ten ticks at 1.5 seconds each, clocks advance, an Arsenal goal lands at 71 minutes, marks move, and PnL, implied probability, and exposure recompute live on screen; the state then holds. Append `?static=1` to the URL to freeze the replay, which is what the site tests and screenshots use.

### Wallet chip and paste fallback

The topbar wallet chip connects a wallet in read-only mode or accepts a pasted public key, then displays a truncated address so you can see which account you are inspecting. The app never requests a signature and never constructs a trade. If no wallet extension is present (a common judge laptop situation), the paste-a-public-key fallback still shows the full cockpit.

### Disclosure footer

A footer is always on screen with the data source label (fixture or live), the play-money notice, the soccer-only data rights scope, and the plain statement that Halftime is not a venue and not advice. Every honesty statement lives here permanently rather than in the topbar. It is deliberately boring and deliberately permanent.

### Fixture-first demo mode

The judging demo runs on a synthetic Saturday slate (3 matches, 6 positions, one resolved market) with zero network calls, so it works on a hostile conference network. The footer labels the data as "fixture data: synthetic Saturday soccer slate, not live" on every screen, and live mode (Jupiter Prediction API, which needs an API key and blocks US IPs) is a bonus with automatic fixture fallback, never a demo dependency.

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
