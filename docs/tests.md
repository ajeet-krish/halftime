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

- Observation (not a test failure): `sideline/tsconfig.app.json` does not set `"strict": true` even though AGENTS.md requires TypeScript strict. The tests are written strict style (no any, explicit types) regardless. Orchestrator may want tech lead to enable strict and fix any fallout.
