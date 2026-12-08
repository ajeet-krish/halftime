# Halftime: Game-Day Cockpit for Soccer and Ice Hockey Prediction Markets

Architecture and build plan. Last updated: 2026-11-23.

Renamed from Sideline to Halftime on 2026-12-01 (user decision).

This document is the starting point for the Solana "Perps and Prediction Markets" hackathon build. It contains the hackathon facts, the product definition, the intended architecture, and step by step instructions for the coding agent. The build is solo, devnet only, with play money. Read the whole document before writing code.

---

## 1. Hackathon Details

| Item | Detail |
|------|--------|
| Event | Solana Foundation "Perps and Prediction Markets" hackathon |
| Official page | https://hackathons.solana.com/hackathons/perps-and-prediction-markets |
| Build window | Starts Tue Dec 1, 2026 (user confirmed; official page previously said "one week to build") |
| Submission deadline | Tue Dec 8, 2026, 4:00pm ET (confirmed against docs/RULES.md on Dec 1) |
| Main track prizes | $50,000 main track prize pool from the Solana Foundation (docs/RULES.md; no public breakdown) |
| Sponsor bounty | PREDICTSpark, $1,000 for best use of the pm-AMM, judged on real on-chain traction. Our posture: one devnet pm-AMM market card with honest "devnet play money, devnet traction only" labeling. Do not spend main-track time chasing this prize. Superseded 2026-12-01: pm-AMM bounty dropped, see docs/decisions.md section 1. Main track only. |
| Infrastructure sponsor | OrbitFlare free developer RPC plan. Optional, mention in submission if used |
| Registration | Required on the hackathon site. Submission needs at least one public link (repo, live demo, or video). Up to 3 sponsor tracks per submission |
| Judging guide | "Could this be a real app that people will actually use?" Look for a real user and problem, a working end-to-end demo, a reason it belongs on Solana, and quality of execution |
| Prior registration count | Roughly 590 registered when checked on Nov 11, 2026 |
| Rules caveat | Event-specific rules, judging text, and devnet requirements were not fully published at last check. Re-check the official page on Dec 1 and update this section if anything changed |

Never represent the product as legally compliant, custody-safe, or investment-ready.

---

## 2. Project Definition

### 2.1 One-line pitch

Halftime is a game-day cockpit for soccer and ice hockey prediction markets: one screen groups a fan's open positions by match, shows live scores and PnL in exact cents, discloses who resolves each market and how, and suggests markets based on the matches the fan already follows.

Working name: Halftime. Rename freely if a better name appears, but keep the "cockpit, not a venue" framing.

### 2.2 Why soccer and ice hockey

NFL data is explicitly excluded from prediction-market use in current data agreements (Sportradar terms prohibit prediction-market use without written consent; the NFL excluded prediction markets from its 2026 data deals). We avoid NFL entirely. NBA data requires official data for settlement. Our primary sport is **soccer**, where many competitions and data providers are accessible with fewer rights complications. **Ice hockey** is the secondary sport, included only with venue-provided scores or clearly labeled unofficial feeds. The UI must carry a per-competition data-rights configuration, so a competition is disabled if its data rights are unclear.

Do not claim "official league data" anywhere. Use venue-provided scores from the Jupiter Prediction API or explicitly labeled unofficial feeds.

### 2.3 User and problem

Primary persona: "Multi-match Maya", a fan with 6 open positions across 3 live soccer matches and a second venue type. She checks between matches and wants one answer to "how am I doing in the 3pm slate?".

Accessibility persona: "One-team Oleksandr", follows one club, holds one or two positions, new to prediction markets. He forces plain-language PnL and a trustworthy resolution explanation.

Distribution persona: "Group-chat Sam", wants to drop a position card with the live score into a group chat. He is the growth loop, not the retention loop.

Evidence behind the problem:

- Prediction market venues have enormous volume while portfolio tooling remains category-grouped and pro-trader shaped. Kalshi's cross-market live PnL lives in a pro-oriented view; Polymarket's portfolio is a category list with thin tools.
- Industry commentary calls boom-bust retention the biggest unsolved design problem in prediction markets. We target this problem, we do not claim to have solved it.
- Resolution trust is unfinished: BullpenBrief measured 545 disputes on 143,286 Polymarket markets (0.38%, rising to 1.45% for markets above $100k volume) between Mar 2025 and Aug 2026; polym.uk measured a 13.9% flip rate (60 of 432 disputes settled differently from the disputed proposal). PREDICT's own brief asks builders to "tell users who resolves your markets and how". Do not quote the old "3,005 disputes / 33.5% flip" figures; they were not reproduced by the cited sources.

### 2.4 Problems we solve, honestly graded

| ID | Problem | Grade | Scope in this build |
|----|---------|-------|---------------------|
| P1 | No match-shaped organization. Fans think in matches, portfolios are grouped by category or venue | CRITICAL | Match rail with nested positions. Demo spine |
| P2 | Live-state lag. Position PnL and live score are never on the same screen | CRITICAL | Score strip plus PnL that moves when marks move. Wow moment 1 |
| P3 | Resolution opacity. Who resolves, with what criteria, was there a dispute? | CRITICAL (thin) | Drawer shows authority label, verbatim criteria, dispute badge, and our hash-chain record where present. Wow moment 2 |
| P4 | Discovery disconnected from holdings. Suggestions ignore what the fan already holds | CRITICAL (thinnest) | Rules-based strip from `GET /events/suggested/{pubkey}` with disclosed rationale |
| P5 | Fragmentation across venue types | NICE | Only claim what the Jupiter API actually returns. Verify on Day 1 |
| P6 | Fan-language money. Pros see ticks, fans think in dollars and cents | NICE | Integer-cents display polish, never presented as a research finding |

Fake claims, forbidden in demo, README, and posts:

- "Real-time official soccer or hockey data". We use venue-provided or labeled unofficial feeds.
- "AI personalization". Ranking is rules-based and disclosed.
- "We fix retention" or "users win more". We target retention, we display PnL.
- "We operate a venue" or "we provide liquidity". We link out to venues via Blinks and never hold funds or match orders.

### 2.5 Explicit non-goals

No order book, no matching engine, no custody, no wallet signing for the user, no real-money flows, no mainnet deployment, no licensed sports data product, no personalized investment advice, no betting recommendations. Jupiter and the venues own execution and settlement. We own the game-shaped layer.

---

## 3. Scope for Dec 1 to Dec 5

### 3.1 Must have (demo cannot run without these)

- Wallet connect (read-only) and a visible "devnet play money" badge.
- Jupiter Prediction API client behind an adapter interface.
- Fixture capture and replay mode, default for judging. A visible "fixture data" badge whenever fixtures are active.
- Match grouping: positions from `GET /positions` mapped to matches, with an explicit "Unmatched" bucket. Never silently drop a position.
- Match rail: one card per match with teams, score, competition, clock or minute, nested positions.
- Integer-cents PnL engine with property tests. No float anywhere in money paths.
- Disclosure and data-source footer, plus per-competition data rights configuration.
- User stories US-1, US-2, US-6 from section 3.3.

### 3.2 Should have (demo is flat without these)

- Position detail drawer: entry, mark, PnL, resolution authority label, venue criteria quoted verbatim, dispute badge.
- Resolution provenance display and at least one devnet hash-chained record with one-click verify (US-3, US-7).
- Discovery strip with per-card rationale and a "why am I seeing this?" tooltip (US-5).
- Edge states: empty portfolio, stale score, resolved mid-session, API down falls back to fixture mode.

### 3.3 User stories and acceptance criteria

| ID | Story | Priority | Acceptance |
|----|-------|----------|------------|
| US-1 | As Maya, see all positions grouped under the match they belong to | Must | 6 positions across 3 events render under exactly 3 match cards plus an Unmatched bucket if needed |
| US-2 | As Maya, see PnL in dollars next to the live score | Must | PnL renders from integer cents as +$X.XX or -$X.XX, updates on mark update, property test proves no float enters money paths |
| US-3 | As Oleksandr, see who resolves a market and how | Must (thin) | Every drawer shows authority label and verbatim venue criteria; no interpretation of criteria text |
| US-4 | As Sam, share a position card with the score attached | Could | Card renders teams, score, play-money PnL, disclosure footer, Blink deep-links to the venue |
| US-5 | As Maya, see suggestions tied to matches I hold | Should | Strip populates from suggested endpoint with rationale and tooltip; ranking rules documented in the repo |
| US-6 | As a judge, the demo works with no network | Must | Fixture mode completes the full script with zero network calls and a fixture badge |
| US-7 | As a judge, see a resolution provenance record | Should | One devnet record with market id, outcome, source, timestamp, prior hash verifies in one click |
| US-8 | As a judge, see the pm-AMM integration | Could, gated | One devnet pm-AMM market renders as a regular match card with YES/NO marks. No bounty work before US-1 through US-6 pass. Superseded: bounty dropped, see docs/decisions.md section 1. |

### 3.4 Cut order under pressure

Cut first: US-8 pm-AMM card, US-4 share card, pnl-history sparkline, leaderboards, websocket upgrades (polling is fine), mobile polish. Keep fixture mode, PnL, match grouping, and resolution display at all costs.

---

## 4. Architecture

### 4.1 Data flow

```
   Live mode                                Fixture mode (default for judging)
   Jupiter Prediction API -----\            recorded or schema-faithful JSON
   GET /positions               \           fixture files -------------------\
   GET /events/scores            >-- Adapter ---> Domain engine <------------/
   GET /events/suggested/{pk}   /              (grouping, PnL, rules)
                                                      |
                                                      v
                                       React cockpit (match rail, drawer,
                                       discovery strip, disclosure footer)
                                                      |
                                   read-only Anchor provenance client
                                                      |
                                  devnet hash-chain resolution records
```

Both modes implement the same `PredictionSource` interface. The app picks mode at startup. Fixture mode makes zero network calls. Live mode degrades to fixture mode automatically with a visible badge if the beta API fails.

The adapter boundary is the highest-value architectural decision: Jupiter's beta API contract may change, and the demo must not depend on it.

### 4.2 Components

| Component | Responsibility | Notes |
|-----------|----------------|-------|
| `src/data/source.ts` | `PredictionSource` interface and mode switch | Types: `Position`, `Match`, `Score`, `ResolutionInfo`, `Suggestion`. All money values are integer cents or scaled integers |
| `src/data/jupiterClient.ts` | Live adapter over Jupiter Prediction API | Verify `GET /positions` semantics on Day 1. If it only returns Jupiter-routed positions, say "cross-market" not "cross-venue" |
| `src/data/fixtureClient.ts` | Replay adapter and fixture recorder | Prefer a captured real slate. If none is available before Day 3, author a schema-faithful synthetic fixture and label it clearly |
| `src/domain/grouping.ts` | Map positions to matches by event id, title heuristics as fallback | Unmatched bucket required |
| `src/domain/money.ts` | PnL, exposure, max payout, bankroll in integer units | Port from settlement-race `app/src/lib/money.ts` and extend for outcome-token price precision using the `rate_scaled` pattern from `ticket.ts` |
| `src/domain/discovery.ts` | Rules-based ordering of suggested markets | Rules live in a readable file and are linked from the UI tooltip |
| `src/domain/rights.ts` | Per-competition data rights config | Disables competitions with unclear rights. No NFL, no NBA official-data claims |
| `src/ui/MatchRail.tsx` | Match cards, score strip, nested positions | Port layout language from settlement-race `RaceTrack`, `LaneView`, `TimelineControl`, `EventLog` |
| `src/ui/PositionDrawer.tsx` | Resolution authority, criteria, provenance affordance | Quotes criteria verbatim, never interprets |
| `src/ui/DisclosureFooter.tsx` | Data-source labels, geoblock notice, play-money badge | Always rendered |
| `programs/halftime-provenance` | Thin Anchor program: resolution record accounts and `anchor_chain_head` | Port of settlement-race `anchor_chain_head`, `evidence`, and chain verification. No FX escrow logic |
| `src/devnet/pmAmmCard.ts` | Optional devnet pm-AMM market card | Gated behind US-1 through US-6. Honest devnet label. Superseded: not built, bounty dropped. |

### 4.3 Data contracts (minimum)

```
Position { marketId, matchId | null, eventPubkey, side, sizeCents,
           entryPriceScaled, markPriceScaled, venue, resolutionAuthority,
           criteriaText, disputeSignal | null }
Match { id, competition, teamA, teamB, kickoffTs, status,
        score: { a, b, clockLabel, sourceLabel, lastUpdatedTs } }
ResolutionInfo { authority, criteriaText, disputed, sourceUrl | null }
Suggestion { marketId, headline, rationaleCode, targetMatchId | null }
ProvenanceRecord { marketId, outcome, source, timestamp, priorHash }
```

Prices use scaled integers (for example 10000 = $1.00). Money is `u64` in Rust and `bigint` or integer arithmetic in TypeScript. JSON carries decimal strings, never floats for money.

### 4.4 Onchain, offchain, third party

| Layer | What lives there |
|-------|------------------|
| Third party onchain | Venue positions, outcome tokens, marks, settlement. Read only for us |
| Our onchain | Anchor resolution provenance records and chain head on devnet. Optional devnet pm-AMM market |
| Our offchain | Cockpit app, game grouping, PnL math, discovery rules, fixture replay, share cards |
| Third party APIs | Jupiter Prediction API, wallet connector, venue deep links, venue-provided scores |

KYC, sanctions screening, geoblocking, and market resolution are venue responsibilities. We display their notices and never try to bypass them.

### 4.5 Reuse from settlement-race (all phases complete as of Nov 23, 2026)

Source project: `/Users/ajeet/Projects/finance/settlement-race`. Copy patterns, not the whole app.

| Existing asset | New role | Reuse level |
|----------------|----------|-------------|
| `app/src/lib/provenance.ts`, `ChainHead`, `anchor_chain_head.rs` | Resolution record hash chain, chain head, verification | Pattern reused close to verbatim, new event types |
| `app/src/lib/evidence.ts` | Attach, fetch, and verify resolution evidence and score snapshots | Reused verbatim with new fetchers |
| `app/src/lib/money.ts` | All PnL, exposure, and bankroll math | Pattern reused, extend decimal config |
| `app/src/lib/ticket.ts` (`canonicalJson`, `ticketHash`, `schema_version`) | Canonical hashing of resolution records and fixture schemas | Pattern reused |
| `app/src/lib/programClient.ts` + `mockClient.ts` + fixtures | Live/fixture duality, deterministic CI, offline demo | Reused as the core architecture |
| `app/src/engine/clock.ts` + `advance_clock.rs` | Match clock and mark deadlines with deterministic replay | Pattern reused |
| Scenario lifecycle and driver-only signer matrix | Market record lifecycle and single-writer provenance driver | Pattern reused |
| `app/src/components/race/*` | Match rail layout and timeline scrubber | Layout language reused, components rewritten |
| `app/src/components/provenance/*`, `VerifyCard.tsx` | One-click record verification UI | Reused with new labels |
| `app/src/components/learn/*` | Disclosure and "how resolution works" explainer | Pattern reused |
| `app/src/lib/__tests__`, LiteSVM Rust suite | Golden replays, PnL property tests, API contract regression tests | Harness reused, corpus new |

Do not copy the FX-specific 12-instruction program, USD/CAD ledgers, or escrow payout caps. The new Anchor program is thin.

### 4.6 Stack decisions

- React + TypeScript strict + Vite. No implicit any, no unchecked nulls.
- `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet` for client work. The older `@solana/react-hooks` package is no longer maintained despite being named in some official text. Gill is not recommended for new code.
- Anchor only for the provenance program. Use Solana MCP docs (`list_sections`, `get_documentation`, `Solana_Documentation_Search`) to verify APIs instead of relying on memory. Run `program_autofixer` on any Rust program code before declaring it done.
- LiteSVM or Surfpool for program tests. Polling is acceptable for score updates; websockets are optional.
- Actions and Blinks for share cards and venue deep links only. The app never constructs or signs a user trade.

---

## 5. Agent Instructions: How to Start Building

These instructions assume a fresh repo in this folder. Work in order. Report blockers early rather than inventing API behavior.

### Step 0, Dec 1 morning, verify facts (30 minutes)

1. Open the official hackathon page and confirm the Dec 5 deadline and current round. Update section 1 if needed.
2. Check Jupiter Prediction Market API docs (`https://developers.jup.ag/docs/prediction`) and confirm: base URL, auth requirements, whether builder terms allow a public demo frontend, and whether `GET /positions` returns positions across venue types or only Jupiter-routed ones. Write the answer into a `docs/api-notes.md` file in this repo.
3. Ask in the PREDICT Discord whether the $1,000 bounty accepts devnet traction. Record the answer. If it requires mainnet traction, keep US-8 but drop any claim that we are competing for the bounty.
4. Register for the hackathon and the OrbitFlare RPC plan if useful.

### Step 1, scaffold the app (Day 1)

```bash
npm create vite@latest halftime -- --template react-ts
cd halftime
npm install @solana/kit @solana/react @solana/kit-plugin-wallet
npm install -D vitest @types/node
```

Set TypeScript `strict: true`. Create the folder structure from section 4.2. Define `PredictionSource` and all data contracts from section 4.3 before any UI work. Write a fixture recorder script that captures API responses to `fixtures/` with timestamps.

Kill criterion: if `/positions` cannot be mapped to matches, switch to title heuristics on Day 1 and move on. Do not spend more than two hours on mapping.

### Step 2, fixture-first domain engine (Day 1 to Day 2)

Implement `fixtureClient.ts`, grouping, and integer-cents PnL. Write property tests:

- No float enters any money path.
- PnL renders from integer cents as signed dollar strings.
- Six positions across three events produce exactly three match groups.
- Unmatched positions appear in an explicit bucket.

Author a schema-faithful synthetic soccer fixture (three matches, six positions, one resolved market) if no live capture exists. Label it "fixture data" in the UI.

### Step 3, cockpit UI (Day 2 to Day 3)

Build the match rail, score strip, nested positions, status bar, and disclosure footer. Then the position drawer with authority label and verbatim criteria. Use the settlement-race race components as layout references. Keep it mobile-first. Poll scores every 15 to 30 seconds in live mode. Always show "last updated" and grey stale scores; never invent a score.

### Step 4, provenance record (Day 3 to Day 4)

Port `anchor_chain_head` and the provenance chain into a thin Anchor program with one account type: `ResolutionRecord { market_id, outcome, source, timestamp, prior_hash }`. Write a LiteSVM test that appends two records and verifies the chain. Add a one-click verify affordance in the drawer. Keep this on devnet.

Call `program_autofixer` on the Rust code before considering it done, and re-run after each fix pass.

### Step 5, discovery, share card, optional pm-AMM (Day 4)

Wire the suggested endpoint with rules-based rationale and a "why am I seeing this?" tooltip. Add the share card and Blink deep link if time allows. Only after US-1 through US-6 pass, add one devnet pm-AMM market as a regular match card with the honest traction label. Superseded: pm-AMM card not built; bounty dropped per docs/decisions.md section 1.

### Step 6, demo and submission (Day 4 to Day 5)

Rehearse the script in section 6 in fixture mode with zero network calls. Record a video. Write the README with a table of what is ours versus Jupiter and the venues. Include the disclosure guardrails and the play-money note. Submit before Dec 5 with repo, demo, and video links.

### Verification commands

```bash
npm run build
npm test
cargo test --manifest-path programs/halftime-provenance/Cargo.toml  # when the program exists
anchor test                                                        # if Anchor workspace is added
```

### Decision rules for the agent

- Main track ($50K first) always outranks the $1K bounty.
- Fixture mode always works. Live mode is a bonus.
- If a third-party API is ambiguous, write down the assumption and keep going. Never fabricate behavior.
- If a feature requires custody, order matching, licensed data, or advice language, stop and flag it instead of building it.
- No em dashes, double hyphens, or dash equivalents in code comments, docs, or posts. Use commas, colons, parentheses.

---

## 6. Judge Demo Script, 3 to 5 Minutes

Set the scene with soccer fixtures. Use a three-match Saturday slate with six positions. Replace club names with the fixture's actual teams once captured.

| Time | What the judge sees | What you say |
|------|---------------------|--------------|
| 0:00 to 0:30 | Two venue apps side by side, cut to one cockpit | "It is Saturday, three matches live, six positions, two venue types. Each venue shows me its slice. None shows me my afternoon." |
| 0:30 to 1:30 | Three match cards, scores ticking, PnL moving on mark updates. Zoom on one card with three positions, net +$6.40 | "One screen, grouped by match, not by category. Watch this number. A goal changes the mark, and the PnL recomputes in exact cents. This is the view a fan already has in their head." Wow 1 |
| 1:30 to 2:15 | Open a position drawer: authority label, verbatim criteria, dispute badge, hash-chain record, one-click verify | "About 1 in 8 Polymarket disputes ends with a different outcome than the disputed proposal. So 'who decides and how' is not pedantry. We quote the criteria without spin and keep an independent record where we logged the outcome." Wow 2 |
| 2:15 to 3:00 | Discovery strip: "Because you hold Arsenal vs Chelsea positions", rationale tooltip | "Discovery that knows what you hold. The ranking is rules we wrote and disclosed. No black box, no advice language." |
| 3:00 to 3:45 | ~~Optional devnet pm-AMM market appears as just another match card~~ | "A PREDICT pm-AMM market for one match, devnet play money, labeled honestly. Venues come and go. The game-day layer is what the fan keeps." Wow 3. Superseded: cut from demo, see docs/decisions.md section 1. |
| 3:45 to 4:30 | Close on the full cockpit | "Real user: the multi-match fan on a Saturday. Real problem: prediction markets solved liquidity and ignored the portfolio experience. Why Solana: positions, marks, and settlements are already on-chain accounts here, one wallet spans venues through Jupiter, sharing is a Blink not a screenshot, and a provenance record costs a fraction of a cent to write. Jupiter aggregates venues and scores, the venues hold the books and resolve. We own the game-shaped layer." |

Memorize these lines:

- Real user and problem: "Prediction markets have a retention problem, not a liquidity problem. Fans open positions across matches on the weekend and the tooling is pro-trader shaped. There is no cockpit that speaks match-day language."
- Why Solana: "The fan's entire match-day state is already on-chain: positions, marks, settlements. One screen streams live state at websocket speed with one wallet, sharing is a Blink, and a resolution provenance record costs less than a cent to write."
- Ours versus theirs: "Jupiter aggregates, the venues hold the books and resolve, we own the game-shaped layer. We are the cockpit, not another venue."

---

## 7. Positioning Notes

One-sentence hook:

"Prediction markets solved liquidity and ignored retention; I am building the match-day cockpit that makes a soccer fan want to come back next Saturday."

30-second version:

"Picture Saturday: three matches, six positions, two venues, three tabs, no idea if you are up or down. My app shows one screen grouped by match, live score, PnL in cents updating as the game moves, and a 'who resolves this and how' panel with an on-chain record you can verify. The insight is that prediction markets have a retention problem, not a liquidity problem, and the fix is cheap to build on Solana because all the state is already there."

LinkedIn structures (draft openers only):

- Launch post: "Prediction markets have a $45B+ volume problem and a 3-tab UX problem. I built the missing match-day screen. [demo video]" Bullets: the Saturday problem screenshot, the cockpit, the trust panel, built on Jupiter API and Solana state, devnet play money and disclosed rules, one surprise from the build. CTA: "Try the demo and tell me what your match-day screen is missing."
- Insight post: "Prediction markets don't have a liquidity problem. They have a retention problem." Bullets: boom-bust diagnosis, categories versus matches, the measured dispute and flip rates (0.38% disputed, 13.9% flip among disputed), cockpit not venue, why Solana makes the glue cheap. CTA: "If you run a prediction market product, I will show you the prototype in five minutes."
- Build in public: "Five days to build a match-day cockpit for prediction markets solo. Day 1 lessons already hurt." Bullets: scope cuts, the sports-data rights wall and honest routing around it, integer cents versus floats, fixture-first demo strategy, the provenance feature that almost became a second product. CTA: "Follow along, and roast the demo before judges do."

Hashtag pool: #Solana #PredictionMarkets #BuildInPublic #Hackathon #SportsTech #ProductDesign #Fintech.

Never post claims of official data, returns, venue operation, or compliance. Put "devnet play money" in the UI, video narration, README, and every post.

---

## 8. Risks, Guardrails, Open Questions

| Risk | Mitigation |
|------|------------|
| Sports data rights | Soccer first, per-competition rights config, venue-provided scores only, unofficial feeds labeled, no NFL, no NBA official-data claims |
| Jupiter API beta instability | Adapter interface, fixture replay default, auto-fallback with visible badge, no demo dependency on live uptime |
| `GET /positions` may be Jupiter-only | Verify Day 1. Say "cross-market" not "cross-venue" until proven otherwise |
| Fast-follow competitors (Terrace, Kickr, PredictTok, Foresee) | Differentiate on match-first PnL plus resolution provenance plus disclosed rules. Ship speed and honesty are the edges |
| Scope creep for a solo five-day build | Ordered cut list, Day 4 gate for pm-AMM work, fixture mode as the safety net |
| Bounty traction requirement | Devnet card with honest labeling. Main track is the real target |
| Advice and gambling optics | No recommendations, no "win more", no gamification of losses, geoblock and disclosure footer on by default |
| AI claims | Rules-based and disclosed only. No model claims, no unverifiable personalization |

Open questions to close during the build:

1. Is the Dec 5 deadline the active round, and what are the final event-specific rules?
2. Does Jupiter's `GET /positions` cover multiple venue types, and do builder terms allow a public demo frontend?
3. Is API key or partner access required for the Prediction API?
4. Does the PREDICT bounty accept devnet traction at all?
5. Which soccer competitions and hockey leagues have accessible venue-provided or clearly labeled unofficial score feeds? Keep the rights matrix in `src/domain/rights.ts`.

---

## 9. Source Notes

Key sources used to build this plan (recheck before quoting numbers publicly):

- Official hackathon page: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- Solana Foundation Request for Startups, "Game-day mode for prediction markets", Kyle Samani, Nov 9 2026: https://solana.com/request-for-startups
- Jupiter Prediction Market API: https://developers.jup.ag/docs/prediction
- Solana MEV protection: https://solana.com/docs/defi/mev-protection
- Solana Actions and Blinks: https://solana.com/docs/tools/actions
- Solana official TypeScript clients: https://solana.com/docs/clients/official/javascript
- Solana program testing with LiteSVM: https://solana.com/docs/tools/litesvm
- Solana DvP program (context for future expansion, not needed for this hackathon): https://solana.com/docs/tokenization/dvp
- Resolution dispute statistics: Predge benchmark https://data.predge.io/benchmark, BullpenBrief analysis https://bullpenbrief.com/how-often-do-polymarket-markets-end-in-dispute-we-analyzed-143000/, Fidonis integrity report https://fidonis.org/integrity/polymarket/2026-11/
- Sports data rights: Sportradar developer terms https://developer.sportradar.com/sportradar-updates/page/terms-and-conditions, iGaming Times coverage of NFL exclusion and Sportradar prediction-market deals (Aug 27 2026)
- Settlement-race reference project: /Users/ajeet/Projects/finance/settlement-race (read its AGENTS.md and docs/architecture.md before porting code)
