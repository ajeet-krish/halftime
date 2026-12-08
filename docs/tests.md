# Halftime Test Results

Last updated: 2026-12-07

## 2026-12-01 - MVP test set: money and grouping Test Report

Test files added (no src changes):

- `src/domain/__tests__/money.test.ts` (17 tests)
- `src/domain/__tests__/grouping.test.ts` (5 tests)

Command: `npx vitest run` from the repository root (Vitest 5.1.2)

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| pnl_cents exact positive division (6000 - 5000) * 10000 / 10000 = 1000 | PASS | bigint, 1000n |
| pnl_cents exact negative division (4000 - 7000) * 5000 / 10000 = -1500 | PASS | bigint, -1500n |
| pnl_cents truncation case: entry 6200, mark 6150, size 2500 gives -12.5 stored as -12 | PASS | truncation toward zero proven |
| pnl_cents positive truncation 0.5 stored as 0 | PASS | non divisible product |
| pnl_cents negative truncation -0.25 stored as 0 (floor would give -1) | PASS | proves toward zero, not floor |
| pnl_cents irreducible fraction 95.6571 stored as 95 | PASS | 956571 / 10000 = 95n |
| pnl_cents large negative loss -1999.8 stored as -1999 (floor would give -2000) | PASS | negative truncation |
| pnl_cents full dollar move on 100 dollar size = 10000 | PASS | exact |
| format_cents_signed 123456n is +$1,234.56 | PASS | |
| format_cents_signed -5n is -$0.05 | PASS | |
| format_cents_signed 0n is $0.00 | PASS | |
| format_cents_signed 100n is +$1.00 | PASS | |
| parse_cents accepts plain integer strings (control) | PASS | "123456", "-7" |
| parse_cents rejects "1.5", "1e3", "", " 12" | PASS | all four throw |
| parse_scaled rejects 13 digit string, accepts 12 digit boundary | PASS | "1234567890123" throws |
| exposure_cents notional with truncation (6150, 2500) = 1537n | PASS | 1537.5 truncated |
| max_payout_cents returns size unchanged | PASS | 2500n, 0n, 999999n |
| groupPositions six positions across three matches produce exactly three groups | PASS | summary 3/6/0 |
| groupPositions null matchId lands in unmatched, not dropped | PASS | summary 2/4/1 |
| groupPositions unknown matchId goes to unmatched | PASS | summary 2/3/1 |
| groupPositions ordered by kickoffTs ascending regardless of input order | PASS | input order preserved in matches array |
| groupPositions does not mutate matches or positions inputs | PASS | structuredClone before/after equal |

### Coverage Summary

- Money engine: pnl_cents (8 hand computed rows including both truncation directions and negative PnL), format_cents_signed (4 format cases), parse_cents rejection table plus control, parse_scaled 12/13 digit boundary, exposure_cents truncation, max_payout_cents identity.
- Grouping: 3 group distribution 3/2/1 with summary counts, null matchId to unmatched, unknown matchId to unmatched, kickoffTs ascending sort, input immutability via structuredClone, plus summary accounting that every position appears exactly once.
- Invariant style check: groupingSummary positionCount equals groups plus unmatched in every scenario, so no position is ever dropped or double counted. Money invariant: every pnl_cents result is a bigint equal to the exact hand computed integer, proving no float enters the money path.
- Not covered by this MVP set: add, sub_checked, fmt, JSON output, fixture source adapters, UI components.

### Failure Analysis

None. All 22 tests pass. `npx tsc -b --force` also exits 0, so the new test files type check with the project tsconfigs.

### Notes for Other Agents

- Observation (resolved 2026-12-01): `tsconfig.app.json` now sets `"strict": true` (orchestrator enabled it after this note; zero fallout, tsc clean). The tests are written strict style (no any, explicit types) regardless.

## 2026-12-01 - Solana provenance module: Test Report

Test file added (no src changes): `src/solana/__tests__/provenance.test.ts` (19 tests).

Command: `npx vitest run --reporter=verbose` from the repository root (Vitest 5.1.2). Source SHA: fa41fcb.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| canonicalJson produces the pinned sorted key string for a fixed record | PASS | exact pinned string, key order marketId, outcome, priorHash, source, timestamp |
| recordHash returns 64 lowercase hex characters | PASS | regex ^[0-9a-f]{64}$ plus length 64 |
| recordHash is deterministic for the same record | PASS | two calls equal |
| recordHash changes when the timestamp changes | PASS | timestamp 100 vs 101 |
| recordHash differs between a genesis priorHash and a different priorHash | PASS | GENESIS_HASH vs 64 f chars |
| encodeMemo starts with the halftime memo prefix | PASS | startsWith "halftime:v1:" |
| parseMemo of encodeMemo returns the same fields and recordHash | PASS | round trip preserves all 5 fields; returned recordHash equals await recordHash(r) |
| parseMemo rejects a memo without the prefix | PASS | ok false, non-empty error |
| parseMemo rejects garbage JSON after the prefix | PASS | ok false, non-empty error |
| parseMemo rejects schemaVersion 2 | PASS | unsupported schemaVersion |
| parseMemo rejects a priorHash that is not 64 hex characters | PASS | priorHash "xyz" |
| parseMemo rejects a timestamp given as a string | PASS | timestamp "100" |
| parseMemo rejects an empty string | PASS | ok false, non-empty error |
| chainLink returns true when prevHash matches the record priorHash | PASS | 64 a chars |
| chainLink returns false when prevHash does not match | PASS | a chars vs b chars |
| chainLink returns true for a record with the genesis priorHash | PASS | GENESIS_HASH case |
| explorerTxUrl builds the devnet explorer link for a signature | PASS | exact URL with ?cluster=devnet |
| GENESIS_HASH is exactly 64 zero characters | PASS | length 64, ^0{64}$ |
| MEMO_PREFIX is halftime:v1: | PASS | exact equality |

### Evidence Artifacts

| Artifact | Command | Result | Source SHA |
|----------|---------|--------|------------|
| Full suite (verbose) | `npx vitest run --reporter=verbose` in the repository root | Test Files 3 passed (3), Tests 41 passed (41) | fa41fcb |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 | fa41fcb |
| Invariant: memo round trip | parseMemo(encodeMemo(r)) equals r plus matching recordHash | PASS (1 test) | fa41fcb |
| Invariant: hash determinism and sensitivity | same record twice yields equal hash; any change to timestamp or priorHash yields a different hash | PASS (3 tests) | fa41fcb |
| Invariant: chain genesis link | chainLink(GENESIS_HASH, recordWithGenesisPrior) is true | PASS (1 test) | fa41fcb |

### Coverage Summary

- canonicalJson: pinned exact output with sorted keys.
- recordHash: format (64 lowercase hex), determinism, sensitivity to timestamp and priorHash.
- encodeMemo/parseMemo: prefix, full round trip including recordHash equality, and 6 failure modes (missing prefix, garbage JSON, schemaVersion 2, bad priorHash, string timestamp, empty string) each asserting ok false and a non-empty error.
- chainLink: match, mismatch, genesis case. explorerTxUrl exact URL. Constants: GENESIS_HASH 64 zeros, MEMO_PREFIX exact.
- Not covered: PROVENANCE_SCHEMA_VERSION value assertion (implicitly covered by round trip), explorerAddressUrl, RPC_URL env override, live Solana RPC integration (needs network and devnet).

### Failure Analysis

None. All 41 tests pass (19 new plus 22 prior). No src bugs found: provenance.ts and config.ts behave as specified.

### Notes for Other Agents

- The round trip, hash determinism, and genesis chain link serve as the invariant style checks for this module (it is a hashing/memo module, not physics, so no conservation or stability invariant applies).

## 2026-12-01 - Phase 3 (code review F3): verify.ts Test Report

Test file added (no src changes): `src/solana/__tests__/verify.test.ts` (16 tests).

Command: `npx vitest run` from the repository root (Vitest 5.1.2). Source SHA: HEAD 8d86ad4, verify.ts blob 2f54bc7.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| verifyLocal passes every check for a genesis memo verified against its own record | PASS | ok true, all four checks pass, explorerUrl null, chain link detail mentions genesis |
| verifyLocal rejects a memo verified against a record with a different marketId | PASS | binding (F2): ok false, detail names marketId plus both values, hash and chain checks still pass |
| verifyLocal rejects a different outcome in the expected record | PASS | parametrized, field mismatch detail names outcome and the expected value |
| verifyLocal rejects a different timestamp in the expected record | PASS | parametrized, field mismatch detail names timestamp and the expected value |
| verifyLocal rejects a different source in the expected record | PASS | parametrized, field mismatch detail names source and the expected value |
| verifyLocal fails the chain link when a non genesis record is checked with a null prevHash | PASS | detail contains "expected genesis" plus the first 8 hash chars, other three checks pass |
| verifyLocal fails the chain link when prevHash does not match the record priorHash | PASS | priorHash 64 a chars against prevHash 64 b chars, detail contains both hashes |
| verifyLocal passes the chain link when prevHash matches the record priorHash | PASS | 64 a chars on both sides, ok true |
| verifyLocal fails memo parses for plain garbage with no provenance prefix | PASS | ok false, all four checks present and failed, explorerUrl null |
| verifyLocal fails memo parses for provenance prefix followed by invalid JSON | PASS | prefix present but body not valid JSON |
| verifyOnchain verifies the real devnet proof from a canned jsonParsed transaction | PASS | real fixture signature, memo, and record; six checks in order all pass; explorerUrl contains signature and cluster=devnet |
| verifyOnchain reports a missing transaction when the RPC result is null | PASS | result null, single failed "transaction found" check, no throw |
| verifyOnchain fails the rpc reachable check when fetch rejects | PASS | single failed "rpc reachable" check carrying the fetch error message, no throw |
| verifyOnchain fails the rpc reachable check when the RPC returns an error object | PASS | detail contains "RPC error" and the RPC message |
| verifyOnchain decodes a json encoded memo instruction by programIdIndex and base58 data | PASS | plain string accountKeys, programIdIndex 3, base58 data decodes, all six checks pass |
| base58 helper encodes the known vectors used to build the json fallback fixture | PASS | "", "1", "112", hello Cn8eVZg, hello world StV1DL6CwTryKyV |

### Evidence Artifacts

| Artifact | Command | Result | Source SHA |
|----------|---------|--------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 4 passed (4), Tests 57 passed (57) | 8d86ad4 (verify.ts blob 2f54bc7) |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 16 new verify tests all pass, 57 total | 8d86ad4 |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 | 8d86ad4 |
| Lint of new file | `npx oxlint src/solana/__tests__/verify.test.ts` | oxlint exit 0 | 8d86ad4 |
| Invariant: fixture memo integrity | recomputed SHA-256 of the canonical payload equals the recordHash inside fixtures/provenance-proof.json (55d3aea969d422a693d87a88fdfd5174be527873ec9cc86bc459579293af9ac4) | PASS | 2b74747 |
| Invariant: local round trip | encodeMemo(record) then verifyLocal against the same record yields ok true with four passed checks | PASS (1 test) | 8d86ad4 |
| Invariant: encoding and shape lock | canned jsonParsed response passes while the captured RPC request body must contain "encoding":"jsonParsed" | PASS (1 test) | 8d86ad4 |

### Coverage Summary

- verifyLocal: happy path with exact check order, binding mismatch on marketId (F2), parametrized mismatches on outcome, timestamp, and source (three cases), chain link genesis negative, chain link mismatch, chain link match, and two garbage memo shapes (no prefix, prefix plus invalid JSON).
- verifyOnchain: happy path against the real devnet fixture with a canned jsonParsed response, null result (transaction missing), fetch rejection, RPC error payload, and the json encoded fallback (programIdIndex plus base58 data decoded by a local base58 helper pinned to known vectors).
- Regression lock for the F3 Critical bug class: the test asserts the outgoing getTransaction request body requests encoding jsonParsed, so requesting a different encoding while parsing a jsonParsed shape now fails the suite.
- Not covered: live network calls to devnet (fetch is stubbed everywhere), HTTP non ok RPC responses (covered indirectly by the rejection and error payload paths), and explorerAddressUrl.

### Failure Analysis

None. All 57 tests pass (16 new plus 41 prior). No src bug found in verify.ts: every requested behavior matched expected behavior, including the jsonParsed and base58 decode paths.

### Notes for Other Agents

- The base58 helper lives only inside the test file and is pinned to five known vectors, so a broken helper cannot silently make the fallback test pass for the wrong reason.
- verifyOnchain sets explorerUrl before fetching, so a missing or unreachable transaction still returns a non null explorerUrl. The tests document that behavior rather than change it.

## 2026-12-01 - Interactive UI test pass: Site Test Report

Test script added (no src changes): `scripts/test-site.mjs` (Playwright, chromium, headless).
Command: `node scripts/test-site.mjs` from the repository root against the Vite dev server at http://localhost:5173.
Source SHA: 34826b4b7d9d5ca956cda51dc24b5be81309a619. Runtime screenshots written by `scripts/test-site.mjs` to `screenshots/test/` (gitignored, not committed): `01-desktop-fullpage.png`, `02-drawer-open.png`, `03-mobile-viewport.png`.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| 1 Console cleanliness | PASS | 0 pageerrors, 0 console.error, 0 warnings; only vite debug (6) and React DevTools info (3) |
| 2 Load and structure | PASS | 3 match cards, 6 position rows, 3 score chips, slate "+$7.52" matches regex, Fixture data + Devnet badges visible, footer 3 paragraphs |
| 3 PnL math spot check | PASS | rows [925, -400, -240, 160, 37, 270] sum 752 cents = slate 752 cents, exact match |
| 4 Drawer interactions | PASS | open, Escape, backdrop click at (100, 400) hit .drawer-backdrop and closed, inner click kept open, close button closed |
| 5 Focus behavior | PASS | on open activeElement is button.drawer-close; after Escape focus is body (reported only) |
| 6 Verify flow (real devnet) | PASS | 6 PASS lines, 0 FAIL, "Verified", explorer href explorer.solana.com/tx/3JzDL...VTVeH?cluster=devnet, link visible |
| 7 Cross-match drawer | PASS | market chip mkt-liv-bri-1 correct; no "On-chain record" section renders (provenance record is null for non-proof markets), section titles: Side and size, Unrealized PnL, Resolution, Criteria |
| 8 Paste wallet fallback | PASS | chip "7kQm...6iXw" matches 4+...+4; Clear removes chip and input visible again; input stays visible while chip shown (noted as UI nit) |
| 9 Responsive 390x844 | FAIL | document.scrollWidth 406 vs innerWidth 390 (16px horizontal page scroll); .badges row right=406 uncontained, USE button clipped; score chip right=423 is inside overflow-x:auto strip (contained); badges/cards/drawer all visible, drawer width 390 fits |
| 10 Reduced motion | PASS | live-pill::before animationName "none" with prefers-reduced-motion: reduce |
| 11 Loading state | PASS | match cards visible after 129 ms, no lingering "Loading fixture slate..." |

### Coverage Summary

Covers console errors across the whole run, structural counts, money display consistency (engine invariant: row PnL sum equals slate total, 752 cents), all four drawer dismissal paths, focus management, live devnet verification with explorer link, cross-market drawer provenance rendering, paste address fallback, mobile overflow detection (separating page-scroll overflow from contained scroll regions), reduced motion, and load timing. Invariant check: the six displayed position PnL values sum exactly to the displayed slate PnL, proving the row and slate views derive from the same integer cents engine.

### Failure Analysis

Check 9 (responsive): real layout bug, first occurrence, not in hardening-backlog.md.
Root cause: `src/index.css:82` `.badges { display: flex; gap: 8px; }` has no `flex-wrap`, and the paste input is fixed at `width: 180px` (`src/ui/WalletChip.tsx:27`), so the badge row cannot shrink below min-content (232px wallet chip). At 390px viewport the row measures 390px starting at x=16, right edge 406, producing 16px of horizontal page scroll and clipping the USE button.
Expected: `.badges` wraps (like `.topbar` at index.css:61) or the input shrinks; actual: scrollWidth 406 > 390.
Suggested fix: add `flex-wrap: wrap` to `.badges` (and/or `min-width: 0` plus a flexible input width). Owner: frontend work, orchestrator to delegate.

# Halftime Test Results

Last updated: 2026-12-07

## 2026-12-01 - Futures axis and fixture v2: Test Report

Scope: new `describe("futures axis")` block in `src/domain/__tests__/grouping.test.ts` (9 tests) plus new `src/data/__tests__/fixtureV2.test.ts` (4 tests). Existing 57 tests untouched and still green.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| futures axis: two futures positions with one tournamentId share a single tournament bucket | PASS | 1 bucket, groups unaffected, summary 2/1/4/0 |
| futures axis: a futures position with a missing tournamentId goes to unmatched | PASS | unmatched, not dropped |
| futures axis: a futures position with an empty string tournamentId goes to unmatched | PASS | unmatched, not dropped |
| futures axis: futures takes precedence: a futures position with a valid matchId joins the tournament bucket | PASS | documented precedence, match group holds only non futures rows |
| futures axis: tournamentId is ignored for non futures positions | PASS | MATCH_RESULT with tournamentId stays in match group |
| futures axis: tournament buckets are sorted by tournamentId ascending | PASS | inputs inserted out of order |
| futures axis: tournament labels map known ids and fall back to the raw id | PASS | ucl/epl/golden_boot map, "ucl-2027" stays raw |
| futures axis: does not mutate matches or positions on the futures path | PASS | structuredClone comparison |
| futures axis: positionCount accounts for every input exactly once across all three buckets | PASS | invariants on mixed set of 6 |
| slate fixture v2: all six positions carry a market question ending in a question mark | PASS | 6 rows, each ends with "?" |
| slate fixture v2: all six positions declare marketType MATCH_RESULT | PASS | 6 rows |
| slate fixture v2: all six positions carry a non empty resolvesWhen condition | PASS | 6 rows |
| slate fixture v2: no position carries a tournamentId until futures ship | PASS | key absent on every row |

### Coverage summary

- Full suite: 5 files, 70 tests, all passing (`npx vitest run`).
- New coverage: all 8 spec items for the futures grouping axis plus the raw `tournamentLabel` map behavior, and the schema v2 fixture contract (question, market type, resolution condition, no tournamentId).
- `npx tsc -b`: exit 0 (strict type check clean, includes the new JSON fixture import).
- `npx oxlint` on both changed test files: exit 0.
- No invariant failures: no bug found in `src/domain/grouping.ts` or `src/data/source.ts`.

### Failure analysis

None. No open backlog matches.

## 2026-12-01 - Stats fixture and XgChart: Test Report

Test files added (no src changes):

- `src/data/__tests__/fixtureStats.test.ts` (38 tests)
- `src/ui/__tests__/XgChart.test.tsx` (3 tests)

Command: `npx vitest run` from the repository root (Vitest 5.1.2). HEAD 97bd9c2; source blobs: statsSource.ts 0a1ab28, fixtureStatsClient.ts b291e39, XgChart.tsx 899f5b1, stats fixture a6d8bcd, slate fixture 977d80e.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| loadDefaultFixtureStats resolves with a non empty label and fixture mode | PASS | mode "fixture", label trimmed length > 0 |
| fixture carries exactly three stats entries with the slate match ids | PASS | raw stats length 3, ids match, all three resolve via getMatchStats |
| getMatchStats returns a copy: mutating one result does not affect a second call | PASS | mutated shots, xgScaled, series push, point value, events; second call intact |
| getMatchStats unknown match id returns null | PASS | "match-nope-xxx" and "" both null |
| series invariants: A and B start at minute 0 with value 0 (3 ids) | PASS | toEqual {minute: 0, valueScaled: "0"} |
| series invariants: values monotone non decreasing by BigInt compare (3 ids) | PASS | BigInt(curr) >= BigInt(prev) on every adjacent pair, both series |
| series invariants: last series value equals team xgScaled total (3 ids) | PASS | A ends home.xgScaled, B ends away.xgScaled |
| series invariants: every minute integer >= 0 and non decreasing (3 ids) | PASS | Number.isInteger plus order check on both series |
| cross check: possession home + away === 10000n (3 ids) | PASS | bigint sum exact |
| cross check: shots on target never exceed shots (3 ids) | PASS | home and away both |
| cross check: GOAL event count matches slate scoreline (3 ids) | PASS | ars-che 2, liv-bri 2, mci-new 0 |
| cross check: PERIOD events only when series reaches minute 45 (3 ids) | PASS | two matches have PERIOD at 45 with final minute >= 45; mci-new final minute 12 has none |
| cross check: sourceLabel is "modeled xG, fixture data" (3 ids) | PASS | exact string |
| formatScaledXg: 0 -> 0.00, 19200 -> 1.92, 10000 -> 1.00, 500 -> 0.05, 12345 -> 1.23 | PASS | 5 table cases |
| formatScaledXg truncation cases 12345 -> 1.23, 12999 -> 1.29, 9999 -> 0.99 | PASS | integer division proven (12345 / 100 = 123) |
| formatScaledXg throws on "abc" | PASS | BigInt SyntaxError |
| XgChart team key shows both teams with formatted finals, caption shows sourceLabel | PASS | "Arsenal 1.92", "Chelsea 0.73", caption p tag exact |
| XgChart svg carries role img with aria label naming both teams | PASS | svg tag has role="img" plus both team names |
| XgChart empty series render the fallback text and no svg | PASS | "No xG data for this match." present, "<svg" absent |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 7 passed (7), Tests 111 passed (111) | 97bd9c2 |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 41 new tests all pass, 111 total | 97bd9c2 |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 | 97bd9c2 |
| Lint of new files | `npx oxlint src/data/__tests__/fixtureStats.test.ts src/ui/__tests__/XgChart.test.tsx` | oxlint exit 0 | 97bd9c2 |
| Invariant: possession conservation | home.possessionScaled + away.possessionScaled === 10000n for all 3 matches | PASS (3 tests) | a6d8bcd |
| Invariant: xG series conservation | last cumulative point equals the team xgScaled total, both teams, all 3 matches | PASS (3 tests) | a6d8bcd |
| Invariant: scoreline consistency | GOAL event count equals slate score.a + score.b (2, 2, 0) | PASS (3 tests) | a6d8bcd / 977d80e |
| Invariant: fixture copy isolation | mutating a returned MatchStats does not change the next getMatchStats result | PASS (1 test) | b291e39 |

### Coverage Summary

- loadDefaultFixtureStats: resolve, label, mode, exactly 3 entries, slate id match, plus the structural validation path already exercised by the loader itself.
- getMatchStats: defensive copy across home, away, series points, and events; null for unknown and empty ids.
- Series invariants per entry (4 invariants x 3 matches): zero origin, BigInt monotonicity, final value equals team xG total, integer non negative ordered minutes.
- Cross checks per entry (5 x 3): possession sum 10000, shots on target <= shots, GOAL count vs slate scoreline, PERIOD only at final minute >= 45, sourceLabel exact.
- formatScaledXg: 5 pinned cases, 3 truncation cases, 1 SyntaxError throw case.
- XgChart: real component rendered via react-dom/server (no jsdom or testing library in this project, so DOM query APIs are unavailable): team key finals, caption sourceLabel, GOAL and PERIOD labels, svg role img aria label, empty state fallback with no svg.
- Not covered: live ESPN stats adapter (does not exist yet), interactive or layout behavior of XgChart (needs a browser, covered by the Playwright site pass), CHANCE event rendering.

### Failure Analysis

None. All 111 tests pass (41 new plus 70 prior). No src bug found: the fixture client, stats contract, and XgChart match the spec.

### Notes for Other Agents

- Observation (low, not a failure): `formatScaledXg("")` returns "0.00" instead of throwing, because `BigInt("")` is 0n. Only "abc" was in scope and it throws correctly. If empty string input ever reaches the formatter from a live adapter, consider an explicit guard.
- XgChart tests render to a string with `renderToStaticMarkup`; if a DOM based test environment (jsdom + testing library) is added later, these can be migrated to element queries, but the current form needs zero new dependencies.

## 2026-12-01 - Discovery and exposure: Test Report

Test files added (no src changes):

- `src/domain/__tests__/discovery.test.ts` (7 tests)
- `src/domain/__tests__/exposure.test.ts` (4 tests)

Command: `npx vitest run` from the repository root (Vitest 5.1.2). HEAD 0d72a1b; untracked source SHA-256 prefixes: discovery.ts ea66e5691013, exposure.ts 8812627a30fd, discovery-catalog.json b54795f0d79d.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| discovery: held slate returns exactly the 6 warm entries, 3 HOLDS_MATCH first, default limit 3 | PASS | limit 8 gives 6 ids in ranking order, default gives the 3 sug-*-match ids in marketId order |
| discovery: cold entries sug-tot-avl-1 and sug-ucl-real-1 never appear at any limit | PASS | checked at limits 0, 1, 3, 6, 8, 100 |
| discovery: a catalog entry whose marketId equals a held position id is excluded | PASS | entry is otherwise warm (held match), only the marketId exclusion can drop it; control entry survives |
| discovery: rationale text discloses the holding and carries no advice words | PASS | HOLDS_MATCH contains "Because you hold positions on", HOLDS_TEAM contains "Because you follow", no /you should, recommended, best pick/ match |
| discovery: held futures position routes a same tournament entry to HOLDS_TOURNAMENT first | PASS | sug-ucl-real-1 warm with code HOLDS_TOURNAMENT and ranks last; precedence entry with held match plus held tournament assigns HOLDS_TOURNAMENT |
| discovery: two calls on identical input produce identical arrays | PASS | deep equal, plus reversed catalog input yields the same output (total order on unique marketIds) |
| discovery: limit 0 returns an empty array | PASS | limit 0 and limit -5 (clamped by Math.max) both return [] |
| exposure: mixed slate total equals sum of buckets equals yes plus no, in group, tournament, unmatched order | PASS | buckets [4475n, 620n, 1800n, 160n], total 7055n, yes 4195n, no 2860n, all bigint |
| exposure: empty unmatched, empty match group, and empty tournament group are omitted from buckets | PASS | buckets keys ["match-a", "ucl"], total 300n |
| exposure: exposure math spot check mark 7100 size 2500 gives 1775 cents | PASS | manual 7100n * 2500n / 10000n = 1775n, plus truncation case 6150*2500/10000 = 1537n matches money.exposure_cents |
| exposure: empty grouping result yields all zeros and no buckets | PASS | totalCents 0n, buckets [], yesCents 0n, noCents 0n |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 9 passed (9), Tests 122 passed (122) | 0d72a1b |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 11 new tests all pass, 122 total | 0d72a1b |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 | 0d72a1b |
| Lint of new files | `npx oxlint src/domain/__tests__/discovery.test.ts src/domain/__tests__/exposure.test.ts` | oxlint exit 0 | 0d72a1b |
| Invariant: exposure conservation | totalCents === sum of bucket exposureCents === yesCents + noCents on a mixed 5 position slate | PASS (1 test, all bigint, 7055n) | 8812627a30fd |
| Invariant: money formula agreement | hand written mark_scaled * size_cents / 10000 equals computeSlateExposure output (1775n) and equals money.exposure_cents on the truncation case (1537n) | PASS (1 test) | 8812627a30fd / ea66e5691013 |
| Invariant: discovery determinism and total order | two calls deep equal, reversed catalog input deep equal to original order output | PASS (1 test) | ea66e5691013 |
| Invariant: disclosure completeness | every warm suggestion appears exactly once across 6 warm plus 2 cold catalog entries at limit 8 | PASS (1 test) | b54795f0d79d |

### Coverage Summary

- discovery.test.ts: real fixture catalog (8 entries) against a synthetic held slate mirroring the real one (one position each on match-ars-che, match-liv-bri, match-mci-new, team names Arsenal, Chelsea, Liverpool, Brighton, Manchester City, Newcastle). Covers warm count and ranking (MATCH before TEAM, marketId ascending, default limit 3, limit 8), cold exclusion at 6 limits, held marketId exclusion with a warm control entry, rationale disclosure text plus advice word scan across all returned rationales, FUTURES tournament path including tournament over match precedence and HOLDS_TOURNAMENT ranking last, determinism (identity and input order independence), and limit 0 plus negative limit.
- exposure.test.ts: mixed synthetic GroupingResult (2 match groups, 1 tournament bucket, 1 unmatched) with hand computed per position exposure, bucket order and labels ("A vs B", tournament label, "Unmatched"), the total invariant in bigint, empty bucket skipping (unmatched, empty match group, empty tournament group), the 7100/2500 = 1775 spot check cross referenced against money.ts formula and the 6150/2500 = 1537 truncation case, and the all zero empty result.
- Not covered: UI rendering of DiscoveryStrip and the exposure display, live catalog fetch (fixture only), catalog entries with a held marketId that is also cold (exclusion order is unobservable there), PROP marketType specific behavior (no rule keys off it).

### Failure Analysis

None. All 122 tests pass (11 new plus 111 prior). No src bug found: discovery.ts matches the spec on assignment order, ranking, exclusion, and limit handling, and exposure.ts preserves the total invariant and bucket ordering. No open backlog matches.

### Notes for Other Agents

- Discovery ranking is a total order on unique marketIds, so callers may reorder input arrays freely; the test locks this with a reversed catalog call.
- exposure.ts skips groups and tournament groups with zero positions as well as an empty unmatched array; only buckets with at least one position appear.

## 2026-12-01 - Phase 5g season and lines: Test Report

Scope: appended `describe("phase 5g season and lines")` (23 tests) to `src/data/__tests__/fixtureStats.test.ts`. The existing 38 tests in that file are untouched. Under test: optional `MatchStats.season` and `MatchStats.lines` on `src/data/statsSource.ts`, the `season` plus `lines` blocks in `fixtures/stats-soccer-3matches.json`, and the spread copy in `src/data/fixtureStatsClient.ts`.

Command: `npx vitest run` from the repository root (Vitest 5.1.2). Source: HEAD 8daf857 with working tree edits; SHA-256 prefixes statsSource.ts b56f061c4f50, fixtureStatsClient.ts 1e72f871ee0b, stats fixture 90a041f37552, test file 0fbfdd4336de.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| 5g: each of 3 entries, season home and away carry all 10 fields with correct types | PASS (3) | exact key set equality, formLast5 string, 7 count fields integer, 2 xG fields match ^\d+$ |
| 5g: 6 team records: form matches /^[WDL]{5}$/, wins+draws+losses === played, points === wins*3+draws | PASS (6) | ars-che, liv-bri, mci-new home and away |
| 5g: moneyline home+draw+away sums to 10000 (BigInt) | PASS (3) | 5400+2600+2000, 6100+2400+1500, 5700+2500+1800 |
| 5g: total over+under sums to 10000 (BigInt) | PASS (3) | 5100+4900, 5200+4800, 4800+5200 |
| 5g: total.line matches /^\d+(\.\d)?$/ | PASS (3) | "2.5", "3.0", "2.5" |
| 5g: getMatchStats passes season and lines through the copy | PASS | season.home.formLast5 "WWDWW", lines.moneyline.home "5400", lines.total.line "2.5" |
| 5g: optional season and lines objects are shared references between calls | PASS | identity equal across calls, mutation to 999 observed on the next call (leak, see findings), restored to 35 and re-verified |
| 5g: each stats entry finds its slate match and home form has 5 letters | PASS (3) | slate match found by id, form length 5 plus WDL regex |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 9 passed (9), Tests 145 passed (145) | 8daf857 + tree |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 23 new phase 5g tests all pass, 145 total | 8daf857 + tree |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 | 8daf857 + tree |
| Lint of changed file | `npx oxlint src/data/__tests__/fixtureStats.test.ts` | oxlint exit 0 | 0fbfdd4336de |
| Invariant: price conservation | moneyline home+draw+away === 10000n and total over+under === 10000n on all 3 entries | PASS (6 tests) | 90a041f37552 |
| Invariant: season record formula | wins+draws+losses === played and points === wins*3+draws on all 6 team records | PASS (6 tests) | 90a041f37552 |
| Invariant: copy isolation on optional objects | mutation of returned season.home.points is observed by the next getMatchStats call (shared reference), then restored and re-verified at 35 | PASS (1 test, documents the Low finding) | 1e72f871ee0b |

### Coverage Summary

- Fixture shape: exact 10-field key set per team, type checks (string form, integer counts, scaled integer xG strings), for all 3 entries and both sides.
- Formulas: WDL form regex, played sum, points formula across 6 team records. Moneyline and total BigInt sums to 10000, total.line label format across 3 entries.
- Client copy: season and lines survive the spread copy with pinned values (WWDWW, 5400, 2.5), plus shared reference identity and mutation leak behavior with restore.
- Cross fixture: every stats entry resolves to a slate match, home form has exactly 5 letters.
- Not covered: a live stats adapter (does not exist), lines.margin behavior when a moneyline sums below 10000 (fixture always sums to exactly 10000), UI rendering of season or lines (MatchStory not exercised here).

### Failure Analysis

No test failures. All 145 tests pass (23 new plus 122 prior).

Low finding (documented, not a failure): `FixtureStatsClient.getMatchStats` (src/data/fixtureStatsClient.ts lines 48 to 57) spread copies the top level only, so `season` and `lines` are shared references into the client's fixture data, which is the same object as the imported JSON module. Mutating `returned.season.home.points` is visible on the next call (asserted as current behavior). This contradicts the class doc comment claiming every getter returns fresh nested objects. Suggested fix: add explicit copies for `season` (home and away objects) and `lines` (moneyline and total objects) in the returned object. If fixed, update the shared reference test: its identity assertions (`toBe`) would flip to `not.toBe`, and the leak assertion would become 35. Owner: backend-dev, orchestrator to delegate. First occurrence, no hardening-backlog.md match.

### Notes for Other Agents

- The shared reference test mutates the imported fixture data and restores it in the same test; keep that restore if the test is edited, otherwise the points formula test would see 999 on reruns within one file.
- The spread copy already passes optional `season` and `lines` through without changes to fixtureStatsClient.ts (file unchanged from HEAD in this phase).

## 2026-12-01 - Phase 5g copy fix: inverted shared reference test

One-line update: the shared-reference test in `src/data/__tests__/fixtureStats.test.ts` was renamed to "optional season and lines are copied, not shared between calls" and its pins inverted (`not.toBe` identity, mutation to 999 must NOT leak, re-assert 35), and it now PASSes because backend-dev landed the deep-copy fix in `FixtureStatsClient.getMatchStats` (SHA 55099c1c52b3); `npx vitest run` reports Test Files 9 passed (9), Tests 145 passed (145), superseding the Low finding in the 5g report (test file SHA 0852d0c65393).

## 2026-12-01 - anchorRecord.ts ChainHead verify: Test Report

Test file added (no src changes): `src/solana/__tests__/anchorRecord.test.ts` (11 tests). Under test: `src/solana/anchorRecord.ts` (`fetchChainHead`, `verifyAnchorAgainstRecord`, the 80 byte ChainHead layout, and the module private `base58Encode`).

Command: `npx vitest run` from the repository root (Vitest 5.1.2). HEAD 4c31011; source SHA-256 prefixes: anchorRecord.ts f7d4caf073bd, test file 4a9a21061f4c.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| fetchChainHead decodes an 80 byte account from a canned getAccountInfo response | PASS | count 2n read LE at offset 40, lastHashHex "ab" x 32, pdaBase58 passthrough, authorityBase58 equals local encoder output (43 chars, in 32..44); request body pinned to getAccountInfo with encoding base64 |
| fetchChainHead throws when the account data is 79 bytes instead of 80 | PASS | rejects, message contains "79 bytes" and "expected 80" |
| fetchChainHead returns null when the account does not exist | PASS | value null resolves to null, fetch called once |
| fetchChainHead encodes the authority with leading zero bytes preserved as 1 characters | PASS | all zero 32 byte authority encodes to "1" x 32, leading zeros not dropped |
| verify passes all four checks when the chain head matches the recomputed record hash | PASS | recordHash from provenance.ts placed at offset 48; ok true, 4 checks in pinned order, explorerUrl contains /address/, PDA, and cluster=devnet |
| verify fails the chain head check when the account hash differs from the record hash | PASS | detail contains "expected ", first 8 chars of recomputed hash, and "cdcdcdcd"; other three checks still pass; ok false |
| verify fails all four checks with skipped details when the account is absent | PASS | first detail "no ChainHead account at <pda>", other three equal the skipped constant, no throw, explorerUrl still set |
| verify reports failed checks instead of throwing when fetch rejects | PASS | TypeError "network unreachable" surfaces in the exists check, remaining three skipped |
| verify reports failed checks instead of throwing on an RPC error payload | PASS | detail contains "RPC error" and "Invalid params", remaining three skipped |
| verify fails only the count recorded check when the chain head count is zero | PASS | count 0n with matching hash: exists, hash, and authority checks pass; ok false; detail says "no resolution has been recorded" |
| base58 helper pins the local encoder to known vectors used for authority assertions | PASS | "", "1", "112", hello Cn8eVZg, hello world StV1DL6CwTryKyV, plus hex helper ab01 |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 10 passed (10), Tests 156 passed (156) | HEAD 4c31011 |
| New file verbose | `npx vitest run src/solana/__tests__/anchorRecord.test.ts --reporter=verbose` in the repository root | 11 new tests all pass | anchorRecord.ts f7d4caf073bd |
| Type check | `npx tsc -b --force` in the repository root | tsc exit 0 (strict, no unused locals) | HEAD 4c31011 |
| Lint of new file | `npx oxlint src/solana/__tests__/anchorRecord.test.ts` | oxlint exit 0 | 4a9a21061f4c |
| Invariant: chain head cross check | recompute recordHash(record) and place it in the account; verify returns ok true with 4 passed checks; a flipped hash fails exactly one check | PASS (2 tests) | f7d4caf073bd |
| Invariant: decode layout | count at offset 40 LE and last hash at offset 48 round trip through fetchChainHead exactly as built (2n / "ab" x 32) | PASS (1 test) | f7d4caf073bd |
| Invariant: no throw contract | account absent, fetch rejection, and RPC error payload all resolve to a result object with 4 named checks instead of rejecting | PASS (3 tests) | f7d4caf073bd |

### Coverage Summary

- fetchChainHead: happy path decode with request shape pinned (method, PDA param, base64 encoding), 79 byte rejection with the "expected 80" message, null account, leading zero authority encoding.
- verifyAnchorAgainstRecord: happy path with recomputed recordHash (all four checks plus explorer URL with /address/ and cluster=devnet), hash mismatch isolating the "chain head matches memo record" check with the expected prefix in the detail, account absent (4 failed checks, 3 skipped details), fetch rejection and RPC error payload (no throw, failed checks present), count 0n isolating the "count recorded" check.
- base58: `base58Encode` is not exported from anchorRecord.ts (module private at line 104), so the sanity check runs through the happy path (authorityBase58 equals a local encoder pinned to five known vectors) plus a dedicated leading zero test; the local helper itself is pinned so a broken helper cannot mask a src regression.
- Not covered: HTTP non ok RPC responses (indirectly covered by the rejection path), empty pdaBase58 producing a null explorerUrl, live devnet RPC (fetch is stubbed everywhere).

### Failure Analysis

None. All 156 tests pass (11 new plus 145 prior). No src bug found in anchorRecord.ts: the layout offsets (8 + 32 + 8 + 32 = 80), the little endian u64 count, the length check message, the count >= 1n gate, the case insensitive hash comparison, and the 32..44 authority length gate all match the spec. No open backlog matches.

### Notes for Other Agents

- `verifyAnchorAgainstRecord` builds `explorerUrl` before fetching, so an absent account or an RPC failure still returns a non null explorer link; the tests document this rather than change it (same behavior as verify.ts).
- `decodeChainHead` and `base58Encode` are module private in anchorRecord.ts; if direct unit coverage is wanted later, export them rather than testing through the RPC surface.
- This module is hashing and RPC decoding, not physics; the invariant checks used here are the record hash cross check, the layout round trip, and the no throw contract.

- 2026-12-01: HB-031 (bound authority check) is now test covered: `verifyAnchorAgainstRecord` third argument branch has an enforcement test in `src/solana/__tests__/anchorRecord.test.ts` ("authority matches expected" passes on exact match, fails with "does not match" on mismatch), all 158 tests pass.

## 2026-12-01 - Replay module: Test Report

Test file added (no src changes): `src/domain/__tests__/replay.test.ts` (22 tests). Under test: `src/domain/replay.ts` (`REPLAY_EVENTS`, `REPLAY_TICK_COUNT`, the `replayStateAt` fold, the copy-on-write `applyReplay`, and the `replayScore` helper), plus `fixtures/slate-soccer-3matches.json` starting values.

Command: `npx vitest run` from the repository root (Vitest 5.1.2). HEAD 7562a7e; source SHA-256 prefixes: replay.ts 494cdc435ca3, test file e67fa9ceee15.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| replayStateAt: tick 0 has no scores, no marks, and no labels | PASS | toEqual {scores:{}, marks:{}, firedLabels:[]} |
| replayStateAt: negative ticks are also empty (before the first event at tick 2) | PASS | tick -1 and tick -100 empty |
| replayStateAt: tick 3 includes the tick 2 event but none of the tick 4 or tick 6 marks | PASS | mkt-liv-bri-1 "8150" present; mkt-mci-new-1 and mkt-ars-che-1 undefined |
| replayStateAt: the tick 4 mark appears exactly at tick 4 | PASS | absent at 3, "5450" at 4, mci-new clock "14'" |
| replayStateAt: state holds after the last event: tick 10 deep equals tick 8 | PASS | tick 10 and tick 99 both toEqual tick 8 |
| replayStateAt: fired labels accumulate in event order up to the tick | PASS | 3 labels at tick 6 in order, 4 at tick 8 |
| replayStateAt: arsenal chelsea score becomes 2-1 at 71 minutes | PASS | {a:2, b:1, clockLabel:"71'"} |
| replayStateAt: all three arsenal chelsea markets carry their scripted marks | PASS | "8400", "3600", "4100" |
| replayStateAt: earlier events remain applied at tick 6 (cumulative fold) | PASS | liv-bri "8150" and mci-new "5450" still present |
| replayStateAt: mkt-liv-bri-1 holds the tick 2 value through tick 5, then the tick 8 value at tick 9 | PASS | "8150" at 5, "7900" at 8 and 9 |
| replayStateAt: liv-bri clock only overwrite keeps a and b: 55' at tick 5, 63' at tick 9 | PASS | a 2 b 0 unchanged on both |
| applyReplay: returns new arrays and new objects; inputs unchanged (structuredClone compare) | PASS | not.toBe identity on array and every element, clone compare before/after |
| applyReplay: overrides apply (score 2-1, mark moved) while non overridden rows keep original values | PASS | ars-che override exact; ucl mark "2400" kept; non overridden score fresh object, equal values, not.toBe |
| applyReplay on an empty array returns an empty array | PASS | [] in, [] out |
| applyReplay: positions only markPriceScaled changes, every other field is byte equal | PASS | stripped object compare for all 8 fixture rows; sizeCents 2500n intact |
| applyReplay: matches only score changes, kickoffTs untouched, lastUpdatedTs preserved on override | PASS | kickoff 1772886600000, lastUpdatedTs 1772890800000 preserved, stripped compare for all 3 |
| replayScore: a match with no score yet gets a fresh fixture score under an override | PASS | sourceLabel "fixture", lastUpdatedTs 0; non overridden null stays null |
| replayStateAt output shares no mutable state with REPLAY_EVENTS | PASS | mutating state scores and labels does not leak to a fresh fold or to REPLAY_EVENTS |
| PnL: YES position mkt-ars-che-1 moves from +925 to +1250 cents at tick 6 | PASS | pnl_cents 925n then 1250n, delta 325n, hand math cross checked |
| PnL: NO position mkt-ars-che-2 loss deepens from -400 to -1300 cents at tick 6 | PASS | pnl_cents -400n then -1300n, delta -900n, hand math cross checked |
| timeline: REPLAY_TICK_COUNT is 10 and every event tick is within 1 to 10 | PASS | 10, 4 events, each tick integer in [1,10] |
| timeline: event ticks are strictly increasing so the fold order is deterministic | PASS | ticks exactly [2, 4, 6, 8] |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 11 passed (11), Tests 180 passed (180) | 7562a7e |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 22 new replay tests all pass, 180 total | 7562a7e |
| New file verbose | `npx vitest run src/domain/__tests__/replay.test.ts --reporter=verbose` in the repository root | Test Files 1 passed (1), Tests 22 passed (22) | replay.ts 494cdc435ca3 |
| Type check | `npx tsc -b --force` in the repository root | TSC_EXIT=0 (strict) | 7562a7e |
| Lint of new file | `npx oxlint src/domain/__tests__/replay.test.ts` | OXLINT_EXIT=0 | e67fa9ceee15 |
| Invariant: hand computed PnL agreement with money.ts | pnl_cents gives 925n / 1250n for YES and -400n / -1300n for NO, each equal to the independently written (mark - entry) * size / 10000 bigint expression | PASS (2 tests) | 494cdc435ca3 |
| Invariant: fold hold after last event | replayStateAt(10) and replayStateAt(99) deep equal replayStateAt(8) | PASS (1 test) | 494cdc435ca3 |
| Invariant: copy isolation | structuredClone of inputs unchanged after applyReplay, every output element not.toBe its input, and mutating a fold result does not reach REPLAY_EVENTS | PASS (3 tests) | 494cdc435ca3 |
| Invariant: timeline sanity | 4 events, ticks strictly increasing, all integers in 1 to 10, REPLAY_TICK_COUNT 10 | PASS (2 tests) | 494cdc435ca3 |

### Coverage Summary

- replayStateAt: empty base at tick 0 and negative ticks, monotonic accumulation with exact boundary checks (absent at 3, present at 4), cumulative per key overwrite (mkt-liv-bri-1 "8150" through tick 5, "7900" at tick 8 and 9; liv-bri clock 55' to 63' with a and b held), final hold (tick 10 equals tick 8, beyond count holds), and ordered firedLabels.
- The scripted goal: ars-che score 2-1 at "71'" plus all three ars-che marks, with earlier events still applied.
- applyReplay: new array and new object identity for every element including non overridden rows, input immutability via structuredClone, field level blast radius (Position stripped compare outside markPriceScaled, Match stripped compare outside score, kickoffTs/status/team fields byte equal, lastUpdatedTs and sourceLabel preserved on override), empty array, null score fresh builder with sourceLabel "fixture" and lastUpdatedTs 0, non overridden null stays null.
- PnL consequence hand computed against the fixture slate: YES mkt-ars-che-1 (entry 3400, size 2500) 925n to 1250n after the goal; NO mkt-ars-che-2 (entry 6200, size 5000) -400n to -1300n; each cross checked against a standalone bigint expression and delta asserted (325n gained, 900n lost).
- Timeline invariants: REPLAY_TICK_COUNT 10, 4 events, ticks [2,4,6,8] strictly increasing and within 1 to 10.
- Not covered: UI ticker timing in App (replay.ts is pure by design), a hypothetical event with matchId null and a score (cannot occur with the current script), and rendering of firedLabels.

### Failure Analysis

None. All 180 tests pass (22 new plus 158 prior). No src bug found in replay.ts: the fold, copy-on-write, overwrite, hold, and replayScore branches all match the spec. No open backlog matches.

### Notes for Other Agents

- This module is deterministic replay logic, not physics; the applicable invariant style checks are the hand computed PnL agreement with money.ts (integer bigint, no floats), the fold hold (tick past the last event deep equals the last event state), and copy isolation (structuredClone plus reference identity plus mutation probe).
- Fixture helpers in the test copy the imported JSON on every call (mirroring FixtureClient), so tests that mutate fold state cannot poison other tests in the file.

## 2026-12-02 - MatchEvents and events timeline fixture: Test Report

Test files added/extended (no src changes):

- `src/ui/__tests__/MatchEvents.test.tsx` (5 tests, new file)
- `src/data/__tests__/fixtureStats.test.ts` (appended `describe("events timeline fixture")`, 13 tests; existing tests untouched)

Command: `npx vitest run` from the repository root (Vitest 5.1.2). HEAD dbbd94c; source SHA-256 prefixes: MatchEvents.tsx 879123c967c3, XgChart.tsx 47dfeebfceb3, statsSource.ts 4955edb93356, stats fixture 2b0ba4afb09b, fixtureStats.test.ts 5444f95cc753, MatchEvents.test.tsx 472301ac2739.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| events timeline: every event kind within the extended union (3 matches) | PASS (3) | 10 kinds checked: GOAL/CHANCE/PERIOD/SHOT/SAVE/YELLOW/RED/PENALTY/SUB/INJURY |
| events timeline: events chronologically non decreasing per match (3 matches) | PASS (3) | ars-che 9 to 73, liv-bri 6 to 63, mci-new 4 to 10 with a minute 9 tie (CHANCE then SAVE) allowed |
| events timeline: ars-che reveal events beyond start clock 67 include a GOAL at 71 | PASS | 3 events past 67 (69 SHOT, 71 GOAL, 73 YELLOW) |
| events timeline: liv-bri reveal event beyond start clock 54 is the 63 INJURY | PASS | 2 events past 54 (58 SHOT, 63 INJURY) |
| events timeline: every GOAL event carries a non empty label (3 matches) | PASS (3) | trim length > 0; mci-new has 0 goals so vacuously true there |
| events timeline: PERIOD exists for ars-che and liv-bri, absent for mci-new | PASS | mci-new clock 12 is below 45 |
| events timeline: ars-che carries both chart relevant and timeline only kinds | PASS | GOAL/CHANCE/PERIOD present and SHOT/SAVE/YELLOW/SUB present, so the XgChart filter drops something |
| MatchEvents: null clockMinute renders every event as a row | PASS | 3 event-row occurrences, section.events-block and events-list present |
| MatchEvents: clockMinute 15 keeps only the 10th minute shot row | PASS | 1 row, "Shot" present, no "Goal"/"Period"/"Palmer"; minute labels asserted in escaped form (10&#x27;) |
| MatchEvents: clock below every event minute renders an empty output | PASS | component returns null, renderToStaticMarkup yields "" |
| MatchEvents: PERIOD row event-period class, goal chip event-kind goal, team A home abbreviation | PASS | event-row event-period, event-kind goal, ARS and CHE chips |
| MatchEvents: YELLOW renders "Yellow", SAVE renders "Save" | PASS | event-kind yellow/save chips with exact labels |

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` in the repository root | Test Files 12 passed (12), Tests 198 passed (198) | dbbd94c |
| Full suite verbose | `npx vitest run --reporter=verbose` in the repository root | 18 new tests all pass, 198 total | dbbd94c |
| Type check | `npx tsc -b --force` in the repository root | TSC_EXIT=0 (strict) | dbbd94c |
| Lint of new/changed test files | `npx oxlint src/data/__tests__/fixtureStats.test.ts src/ui/__tests__/MatchEvents.test.tsx` | OXLINT_EXIT=0 | dbbd94c |
| Invariant: timeline ordering | event minutes non decreasing across all 3 matches (3 tests), plus reveal events strictly beyond the replay start clocks 67 and 54 | PASS (5 tests) | 2b0ba4afb09b |
| Invariant: clock filter agreement | row count in rendered markup equals input length at null clock and equals only visible rows at clock 15 and clock 5 (empty) | PASS (3 tests) | 879123c967c3 |
| Invariant: chart filter data precondition | ars-che has at least one chart kind and at least one timeline only kind, so XgChart's GOAL/CHANCE/PERIOD filter is exercised by real data | PASS (1 test) | 2b0ba4afb09b |

### Coverage Summary

- Part A (13 tests, appended only): extended kind union membership, chronological non decreasing order per match, reveal events past the start clocks (ars-che 71 GOAL, liv-bri 63 INJURY), non empty GOAL labels, PERIOD presence gated by clock 45, and the chart vs timeline only kind split in ars-che.
- Part B (5 tests): MatchEvents via renderToStaticMarkup (the XgChart.test.tsx pattern, no jsdom in this project): null clock shows all rows, clock 15 filters to the shot, empty filter renders "", PERIOD/GOAL/team chip classes and abbreviations, YELLOW and SAVE human labels.
- Not covered: live DOM interaction (no jsdom/testing library by design), XgChart markup with timeline only kinds mixed in (the data precondition is covered instead), minute 0 boundary and negative clock values, and the PERIOD row team chip showing the home abbreviation rather than a neutral marker.

### Failure Analysis

No test failures after one test-side fix. All 198 tests pass (18 new plus 180 prior).

Test-side fix (not a src bug): the first run of "clockMinute 15 keeps only the 10th minute shot row" failed because `renderToStaticMarkup` HTML-escapes the apostrophe in minute labels (`10'` renders as `10&#x27;`). The assertions were changed to the escaped form; src behavior was correct all along. No src bugs found in MatchEvents.tsx: the clock filter, null branch, empty branch returning null, PERIOD class suffix, kind chips, and abbr helper all match the spec.

### Notes for Other Agents

- Any future renderToStaticMarkup assertion on text containing an apostrophe (minute labels like `45+2'`) must expect `&#x27;`; this is React's static markup escaping, not a defect.
- MatchEvents shows the home abbreviation on PERIOD rows because PERIOD events use team "A" as neutral (documented in XgEvent.team). Not tested as a requirement; flag if design wants a neutral marker instead.
- This is presentational and fixture data code, not physics; the applicable invariant checks are the timeline ordering, the reveal events past the replay clocks, the rendered row count agreeing with the filtered input, and the chart filter data precondition.

## 2026-12-07 - Dec 3 to 7 Test Suite Inventory and Rust LiteSVM Verification

### Rust / Anchor LiteSVM Suite

Command: `cargo test` from the repository root (verified Dec 7, 2026).

- `programs/resolution_record/tests/chain_test.rs`: 3 passed, 0 failed (`double_initialize_fails`, `append_record_by_non_authority_signer_fails`, `initialize_then_append_two_records`).

### TypeScript / Vitest Suite Inventory

Total test files on disk: 21 files across `src/` (150 static `test(` declarations, plus `test.each` expansions). Nine new Vitest files were added in the Dec 3 to 4 live-feeds wave (`3816118` through `d109bda`):

- `src/data/__tests__/liveClient.test.ts`
- `src/data/__tests__/espnStatsClient.test.ts`
- `src/data/__tests__/espnBoard.test.ts`
- `src/data/__tests__/polymarketDiscovery.test.ts`
- `src/data/__tests__/polymarketPositions.test.ts`
- `src/data/__tests__/csvImport.test.ts`
- `src/data/__tests__/useLivePolling.test.ts`
- `src/solana/__tests__/config.test.ts`
- `src/solana/__tests__/heliusWs.test.ts`

Note: `npx vitest run` could not be executed inside the restricted sandbox environment (exited with status 255), so the Dec 3 to 7 Vitest suite was not re-executed in this session; `npx tsc -b && npx vite build` succeeded. Run `npm test` in a normal local shell before final submission to capture a fresh full-suite pass log.
