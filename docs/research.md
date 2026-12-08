# Halftime (Solana Perps and Prediction Markets 2026) Research Notes

Last updated: 2026-12-01 (second pass: live stats, xG, season stats, prediction APIs, futures, Anchor toolchain)

## 2026-12-01 - Stack, pm-AMM, Jupiter API, disputes, competitors

### pm-AMM (verified, docs fetched)
- predict-pm-amm.dev is live and fully readable. Open-source implementation of Paradigm's pm-AMM (Moallemi & Robinson, Nov 2024, paradigm.xyz/writing/pm-amm) on Solana. MIT, mainnet, Anchor program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, same program ID on devnet with mock-USDC faucet.
- Gaussian invariant, uniform LVR; dynamic form scales liquidity by sqrt(T-t). 2% swap fee on USDC leg; YES/NO swaps free; on-chain solvency check every swap; 266 tests.
- 34 instructions per site (MetaDAO page says 26; use the site's 34, flag discrepancy). TS SDK `@pm-amm/sdk`. Agent-friendly: `predict-pm-amm.dev/hackathon.md` (devnet addresses, faucet, zero-to-live-market script) and `/llms.txt`. Reference app: pm-amm-devnet.vercel.app.
- Known limitations (site, section 7): centralized resolution (no oracle/dispute), single-key upgrade authority, no audit, multi-outcome drift.
- Integration difficulty: LOW for a read/quote card on devnet (one session per their claim). HIGH for bounty eligibility: bounty requires pm-AMM as a *core* part plus real on-chain traction (trades/volume/fees), biggest weight.

### Jupiter Prediction API (verified from developers.jup.ag/docs/prediction)
- Endpoints: `/events`, `/events/search`, `/events/{id}`, `/events/{id}/markets`, `/events/suggested/{pubkey}`, `/markets/{id}`, `/orderbook/{id}`, `/events/scores`, `/events/{id}/score`, `/trading-status`; trading `POST /orders`, `DELETE /positions/...`, `POST /execute`; tracking `/orders`, `/history`, `/profiles/{pk}/pnl-history`.
- Constraints: BETA (breaking changes); API key required from Portal (`x-api-key`); US and South Korea IPs restricted; funded in JupUSD or USDC; multi-provider architecture (provider filter on `/events`).
- `/positions?ownerPubkey=` returns cost basis, MTM value, P&L fields. `GET /events/scores` is the venue-provided score source.

### Dispute statistics (plan claims FLAGGED)
- PLAN claims: 3,005 UMA disputes / 2,666 markets Jan 1 to Oct 2 2026; 33.5% flip rate (853/2,543).
- BullpenBrief (a cited source, fetched): 545 of 143,286 markets disputed = 0.38%; $100k+ markets 1.45%; politics 1.89%; sports 0.27%. CC BY data CSV available. Does NOT support 3,005 or 33.5%.
- polym.uk: 13.9% of 432 resolved disputes flipped the proposal (measured 2026-07-10). GambleFiHub: 1.05% of 81,348 markets disputed (Oct 27 2026).
- VERDICT: 33.5% flip rate = UNVERIFIED, conflicts with at least two independent measurements. Use 0.38% dispute rate and 13.9% flip rate, or re-derive from Polymarket gamma API `umaResolutionStatuses`.

### Competitors (partially verified)
- Foresee (foresee.lol): social feed prediction app, Solana, Jupiter + Polymarket powered; 1,850+ Seeker users, 3,700 predictions, $140k beta volume (SagaPad listing, unverified numbers).
- PredictTok: Solana Mobile hackathon winner, TikTok-style vertical scroll over Jupiter markets.
- Cross-venue terminals: Kosmos, ARES Pro, Predikt, Totalis, Kairos (Polymart listing, medium confidence).
- Terrace and Kickr: NOT verifiable as prediction-market competitors in search results; treat as unverified.
- Polymarket portfolio = category list (consistent with plan's claim).

### Sports scores (verified-ish)
- Soccer: football-data.org free tier (top competitions, delayed; live scores paid); API-Football free 100 req/day. Venue-provided via Jupiter `/events/scores` is the plan-compliant primary.
- Hockey: api-web.nhle.com, free, no key, undocumented, personal/non-commercial, no CORS (needs proxy). Community reference: pseudo-r/Public-NHL-API.
- Rights guardrails: no NFL (excluded from prediction-market data deals), no NBA official-data claims.

### Fastest credible 3-day path
- Anchor for the thin provenance program only; pm-AMM consumed via `@pm-amm/sdk` (no program writing).
- Vite + React + TS strict + polling (15 to 30s); `@solana/kit` + `@solana/react`; avoid deprecated `@solana/react-hooks`, avoid Gill.
- No custom indexer: Jupiter API + fixture mode; OrbitFlare WS optional. Helius/Geyser/GT overkill.
- LiteSVM for program tests; Solana MCP (`list_sections`, `get_documentation`, `Solana_Documentation_Search`) for API verification; `program_autofixer` on all Rust.
- Actions/Blinks only for share cards and venue deep links.

### Citations
1. predict-pm-amm.dev (fetched 2026-12-01), github.com/sparkfun-labs/pm-amm
2. Moallemi & Robinson, pm-AMM, paradigm.xyz/writing/pm-amm (Nov 2024)
3. developers.jup.ag/docs/prediction (fetched 2026-12-01)
4. BullpenBrief, "How Often Do Polymarket Markets End in Dispute? 143,000" (fetched 2026-12-01)
5. polym.uk/blog/polymarket-uma-resolution-risk; gamblefihub.com dispute study
6. metadao.fi/projects/predict; hackathons.solana.com/hackathons/perps-and-prediction-markets
7. api-web.nhle.com community docs (pseudo-r/Public-NHL-API); football-data.org; api-football.com pricing
8. solana.com/docs/tools/litesvm, solana.com/docs/tools/actions, solana.com/docs/clients/official/javascript

## 2026-12-01 (pass 2) - Expansion research: live stats, xG, season stats, prediction APIs, futures, Anchor toolchain

### 1. Live in-play match stats (possession, shots, corners, fouls, xG)

| Source | Live on free tier | Limits | Latency | Confidence |
|---|---|---|---|---|
| ESPN hidden JSON (site.api.espn.com) | YES. `scoreboard` + `summary?event={id}` return team stats (possession, shots on target, corners, fouls, passes) during live matches | No key, no CORS restriction (Access-Control-Allow-Origin: *), undocumented, soft limit ~1 req/s per IP, scoreboard cached 1-8s so poll every 10-30s | Seconds level; scoreboard cache 1-8s | Verified 2026-10/11 (cors.dev guide, sportsapis.dev, sportsdataverse docs) |
| API-Football (api-sports.io) | YES, all endpoints on free tier: `/fixtures?live=all` (updates every 15s), `/fixtures/statistics` (updates every 1 min during live), `/fixtures/events`, `/fixtures/players` | 100 requests/day, 10 req/min free. Pro $19/mo = 7,500/day | 15s score, 60s stats | Verified 2026 (api-football.com pricing + how-ratelimit-works pages) |
| football-data.org | NO on free. Scores delayed ~6 min (empirically measured, median 6m04s, range 5m18s-8m45s for goals). Match statistics is a paid Statistics Add-On (EUR 15/mo). Free has fixtures, standings, top scorers, squads | Free: 10 calls/min, 12 competitions (PL, La Liga, Serie A, Bundesliga, Ligue 1, CL, etc.), current season only | Delayed ~6 min | Verified 2026-11 (pricing page, docs, tbayryyev/worldcup-dashboard findings with measured lag) |
| FotMob unofficial (`www.fotmob.com/api/data/matchDetails?matchId=...`) | YES, live stats INCLUDING xG when `general.coverageLevel === "xG"`. Ongoing match responses cached `max-age: 10s` by FotMob | No key; robots.txt disallows /api/*; no rate limit observed (unenforced, unofficial, ToS risk). Old /api/matches paths are 404; use page-embedded data or apigw host | ~10s during play (edge cache TTL) | Verified 2026-09/11 (writeshh/FotMob-API USAGE.md captured live; browse.sh skill notes; dev.to xG article 2026-11-24) |
| Sofascore unofficial | Claims of live stats with xG exist (ToolzerHub wrapper: 100 credits/month) | Vendor claims only | Unverified | Low confidence, vendor blog |
| FBref / Opta | Post-match only, heavy scraping friction, no free API | n/a | Post-match | Unverified, do not build on it |

- CORS note: football-data.org token triggers preflight and only allows `http://localhost` port 80 origin, so browser-direct calls from a Vite dev server (localhost:5173) or a deployed site FAIL. It needs a tiny proxy. ESPN and (reportedly) FotMob search endpoint are CORS-open.
- Verdict for 7-day build: ESPN hidden JSON is the best free live stats path (no key, CORS-open, seconds latency, possession/shots/corners/fouls in `summary?event=` `boxscore.teams`). API-Football free (100/day) works for fixture discovery + one featured match if ESPN coverage is missing. Fixtures: ESPN scoreboard for the match list.

### 2. Expected goals (xG)

- Live xG: FotMob unofficial matchDetails provides an `Expected goals (xG)` stat pair `[home, away]` and per-shot `expectedGoals` in `content.shotmap.shots[]` while the match is ongoing (10s cache), for leagues where coverageLevel is "xG" (big European leagues). This is the only verified free LIVE xG path. Note: shotmap sum can differ slightly from stats-block xG (aggregation differs, e.g. 3.034 vs 2.93); pick one source.
- API-Football xG: NOT a reliable standard field. Public docs list statistics without xG; third-party comparison (TheStatsAPI, Feb 2026) says treat xG availability as inconsistent, verify per league/endpoint. Do not build on API-Football xG.
- Understat: post-match only, no official API; data embedded as hex-escaped JSON (`shotsData`, `teamsData`) in page HTML; 6 leagues (EPL, La Liga, Bundesliga, Serie A, Ligue 1, Russia). Scraping works (2026 guides confirm; a repo notes API changes end of 2025). Good for post-match/season xG tables, not live.
- StatsBomb open data: historical only (github.com/statsbomb/open-data), ~3,961 matches, 80 competition-seasons, no 2026 season, non-commercial user agreement, credit required. Useful to fit a simple shot-based xG model or provide season xG reference data.
- FootyStats / Sbclab: not verified this pass.
- Realistic tiering: (a) live xG = FotMob unofficial (label as unofficial, wrap with fallback); (b) post-match xG = FotMob or Understat scrape cached into fixtures; (c) computed approximation = sum per-shot xG from FotMob shotmap, else estimate from shot counts/positions, clearly labeled "estimated". Verdict: ship live xG behind a feature flag with a graceful "xG unavailable" state; do not promise it for all leagues.

### 3. Season stats (league table, form, aggregates) for fantasy team page

- football-data.org free: standings (league table), top scorers, teams + full squads, head2head, current season only, 12 competitions, 10 calls/min. Form: derive from `/teams/{id}/matches?dateFrom&dateTo` (verified working with free key, APIS.md 2026-10-24). Needs proxy for browser CORS; fine server-side.
- ESPN: standings and league table free via scoreboard/summary (`standings`, `seasonseries` keys) and `/{league}/statistics`; no key; CORS-open. Best free path for a team page.
- FotMob unofficial: league endpoint `api/data/leagues?id=47` includes table views `all`, `home`, `away`, `form`, and `xg` (xG, xGA, xPoints, xPosition per team), plus season stat leaderboards. Unofficial, cache 24h for allLeagues.
- API-Football `/standings` on free tier (100 req/day constrains it).
- Verdict: ESPN (free, live-capable) + football-data.org server-side for table/squad depth; FotMob league endpoint for xG-flavored form if desired. Low risk, all free.

### 4. Real prediction market data (current state, verified 2026-12-01 unless noted)

- Jupiter Prediction API (developers.jup.ag/docs/prediction, fetched 2026-12-01): BETA. Keyless requests now ALLOWED for exploration at 0.5 req/s (quick start shows keyless curl to `/events`); API key from Portal (`x-api-key`) raises to 1 req/s free, paid from $25/mo. US and South Korea IPs are BLOCKED from the Prediction Market API (stated in Geographical Restrictions and FAQ). No hackathon-specific partner program found; RULES.md only promises OrbitFlare RPC for a week. Jupiter bounty on Superteam ("Not Your Regular Bounty") already COMPLETED (May 2026).
- Endpoints (from OpenAPI spec, fetched 2026-12-01): `/events` (params: provider=polymarket|kalshi|bisonfi, category=all|crypto|sports|politics|esports|culture|economics|tech, tags=soccer, filter=new|live|trending|upcoming, includeMarkets, includeAllMarkets for moneyline/spread/totals), `/events/search`, `/events/{id}/markets`, `/events/suggested/{pubkey}`, `/markets/{id}`, `/orderbook/{id}`, `/events/scores`, `/events/{id}/score`, `/trading-status`, `/forecast?marketId=` (numeric forecast time series), `/positions?ownerPubkey=`, `/history`, `/profiles/{pk}/pnl-history`. Prices in micro USD (1000000 = $1). Default provider is polymarket (Jupiter mirrors Polymarket events).
- Polymarket (verified 2026-11-29 by tapeandodds + official docs): Gamma API `gamma-api.polymarket.com` (events/markets/search) public, NO key; CLOB API `clob.polymarket.com` (book, price, prices-history) public reads; Data API `data-api.polymarket.com` for positions. US users: international Polymarket is close-only (can read, cannot open new positions). Polymarket US (QCX, CFTC) has separate public gateway `gateway.polymarket.us` needing no key for markets/events/series/sports data/search/order books/price history. US developer CAN call read-only.
- Kalshi (verified 2026-11-29): `external-api.kalshi.com/trade-api/v2` (or legacy api.elections.kalshi.com) public market data without auth: `/series`, `/events?status=open&with_nested_markets=true`, `/markets`, `/markets/{ticker}/orderbook`, candlesticks. REST prices cached (several seconds lag); WebSocket needs auth even for public channels. Rate limits: Basic tier ~20 reads/s for signed; unauthenticated limits unpublished.
- Discovery feed of soccer markets: Polymarket Gamma `/events?tag_id=` sports/soccer or `tags=soccer` via Jupiter; Kalshi soccer series tickers (EPL etc., exact tickers unverified); Jupiter `/events?category=sports&tags=soccer&filter=upcoming`.
- Verdict: build fixture-first (as planned) with Jupiter keyless read path for non-US, and Polymarket Gamma (keyless, CORS unknown, likely needs proxy) as a US-readable fallback/discovery source. A US judge's browser will hit Jupiter geo-block: automatic fixture fallback with visible badge remains essential.

### 5. Futures / tournament markets (CL winner, Golden Boot)

- Polymarket lists futures: verified 2026-12-01 page polymarket.com/soccer shows "UEFA Champions League: 2027 Champion" (Barcelona 20%, PSG 18%, $82M vol) and "UEFA Europa League: 2027 Champion" ($27M). These are multi-outcome events, one binary market per team (`negRisk` events).
- Jupiter Prediction API includes non-match markets: same `/events` with category=sports and Polymarket provider; events are not all tied to a single match. `liveScore` is null for non-match events. `isTeamMarket`/`team` fields mark team markets; `marketOptions` give multi-outcome labels.
- Golden Boot race: not directly verified; Polymarket historically runs "top scorer" markets (unverified for current season). Search `/events/search?query=` at runtime.
- Grouping model implication: positions with no `beginAt`/no linked fixture (futures, futures-style events) must fall into a non-match bucket: e.g. a "Tournament" rail group or a separate Futures drawer, keyed by event (not match). Suggested rule: matchId present => group by match; else group by eventId with tournament label parsed from title (e.g. "UEFA Champions League: 2027 Champion"). Do not force a fictional kickoff time.
- Verdict: feasible cheaply. A "Futures" pseudo-group is a small domain change to grouping logic.

### 6. Anchor program resources (late 2026)

- Anchor: stable v1.2.2 (2026-10-22, changelog verified); v2 alpha (`anchor-next`, pinocchio-based `no_std`) exists but is not the stable path. `anchor init` default template now uses LiteSVM (Rust tests, no validator). Toolchain gotchas (verified from Solana docs + Anchor changelog): Anchor 1.2 builds SBPF v3 by default; templates in 1.2.0/1.2.1 pinned LiteSVM 0.10 which cannot load v3 (workaround `anchor build --arch v0 && anchor test --skip-build`); Anchor 1.2.2+ pins LiteSVM 0.15 which works. `anchor-litesvm` 0.4 still uses LiteSVM 0.11 (v3 incompatible, same workaround). Prefer `cargo test` with LiteSVM for the thin provenance program; keep program to one instruction.
- LiteSVM quick-test path: `anchor init` creates `programs/<name>/tests/test_initialize.rs` with litesvm dev-dep; or use `anchor-litesvm` crate. Tests load `.so` via `include_bytes!`. `anchor test` on default template runs `cargo test`, no validator. Solana MCP `Solana_Documentation_Search` for API details; `program_autofixer` on all Rust (per delegation rules).
- Solana Playground: relaunched 2026-11-25 at playground.solana.com (official domain, AI agent added), built on beta.solpg.io (still up, still documented in Anchor quickstart). In-browser Anchor project: `build` updates `declare_id!`, `deploy` to devnet by default, `test` runs. Deployment from Playground IS still supported (Anchor docs quickstart + Solana quickstart guide reference it). IDL to web frontend: Playground can export the IDL (target/idl equivalent), and `anchor idl fetch <program-id>` reads the on-chain IDL from program metadata (Anchor stores IDLs on-chain at a deterministic address; `@solana-program/program-metadata` package). Simplest hackathon path: download/copy the IDL JSON into the repo (e.g. `halftime/idls/`) and load it as a static asset with `new Program(idl, ...)` style construction (works with anchor TS client; for `@solana/kit` use the IDL to decode or hand-roll the single instruction's discriminator + borsh layout). Caveat: Playground README lists anchor-lang 0.29.0 as supported crate (possibly stale); if Playground's Anchor is old, hand-writing the thin instruction (8-byte discriminator + u64/bytes args) avoids IDL version friction entirely.
- Verdict: Playground devnet deploy is viable for a single-instruction provenance program with zero local toolchain, but a local `anchor init` + LiteSVM test is the safer primary (repo already plans `cargo test` in programs/). Use Playground only if local toolchain setup slips.

### Citations (pass 2)
1. api-football.com/pricing, /news/post/how-ratelimit-works (fetched 2026-12-01)
2. thestatsapi.com "vs API-Football" xG comparison (2026-02/05)
3. football-data.org/pricing, docs.football-data.org/general/v4/policies.html (fetched 2026-12-01)
4. cors.dev/guides/espn-api, cors.dev/guides/free-football-api (Oct 2026)
5. tbayryyev/worldcup-dashboard docs/findings.md (measured football-data lag, 2026)
6. writeshh/FotMob-API docs/USAGE.md (captured 2026-09-01); dev.to fotmob xg article (2026-11-24)
7. datatooly.xyz understat xG export guide (2026-06-30); jakubflorek77/Understat-scraping-2026
8. github.com/statsbomb/open-data; statsdatastack coverage check (2026-10-18)
9. developers.jup.ag/docs/prediction + OpenAPI prediction.yaml (fetched 2026-12-01)
10. tapeandodds.com prediction market API comparison (2026-11-29, empirically tested keyless reads)
11. docs.polymarket.com, docs.kalshi.com (as of 2026-11-29)
12. polymarket.com/soccer futures listings (fetched 2026-12-01)
13. anchor-lang.com/docs/quickstart/solpg, solana.com/developers/docs/intro/installation/anchor-cli-basics, github.com/solana-foundation/anchor CHANGELOG 1.2.2 (2026-10-22)
14. cryptobriefing.com + dev.to Solana Playground launch coverage (2026-11-25/27)
