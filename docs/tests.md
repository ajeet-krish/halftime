# Sideline Test Results

Last updated: 2026-12-01

## 2026-12-01 - MVP test set: money and grouping Test Report

Test files added (no src changes):

- `sideline/src/domain/__tests__/money.test.ts` (17 tests)
- `sideline/src/domain/__tests__/grouping.test.ts` (5 tests)

Command: `npx vitest run` from `sideline/` (Vitest 5.1.2)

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

- Observation (resolved 2026-12-01): `sideline/tsconfig.app.json` now sets `"strict": true` (orchestrator enabled it after this note; zero fallout, tsc clean). The tests are written strict style (no any, explicit types) regardless.

## 2026-12-01 - Solana provenance module: Test Report

Test file added (no src changes): `sideline/src/solana/__tests__/provenance.test.ts` (19 tests).

Command: `npx vitest run --reporter=verbose` from `sideline/` (Vitest 5.1.2). Source SHA: fa41fcb.

### Results

| Test | Verdict | Notes |
|------|---------|-------|
| canonicalJson produces the pinned sorted key string for a fixed record | PASS | exact pinned string, key order marketId, outcome, priorHash, source, timestamp |
| recordHash returns 64 lowercase hex characters | PASS | regex ^[0-9a-f]{64}$ plus length 64 |
| recordHash is deterministic for the same record | PASS | two calls equal |
| recordHash changes when the timestamp changes | PASS | timestamp 100 vs 101 |
| recordHash differs between a genesis priorHash and a different priorHash | PASS | GENESIS_HASH vs 64 f chars |
| encodeMemo starts with the sideline memo prefix | PASS | startsWith "sideline:v1:" |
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
| MEMO_PREFIX is sideline:v1: | PASS | exact equality |

### Evidence Artifacts

| Artifact | Command | Result | Source SHA |
|----------|---------|--------|------------|
| Full suite (verbose) | `npx vitest run --reporter=verbose` in sideline/ | Test Files 3 passed (3), Tests 41 passed (41) | fa41fcb |
| Type check | `npx tsc -b --force` in sideline/ | tsc exit 0 | fa41fcb |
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
