# Halftime (Solana Perps and Prediction Markets 2026) Research Notes

Last updated: 2026-12-01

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
- PLAN claims: 3,005 UMA disputes / 2,666 markets Jan 1–Oct 2 2026; 33.5% flip rate (853/2,543).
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
- Vite + React + TS strict + polling (15–30s); `@solana/kit` + `@solana/react`; avoid deprecated `@solana/react-hooks`, avoid Gill.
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
