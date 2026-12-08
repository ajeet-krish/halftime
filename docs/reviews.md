# Halftime Reviews

Last updated: 2026-12-07

## 2026-12-01 - Phase 2: Cockpit UI (React/TSX) review

Verdict: FAIL

Scope: src/App.tsx, src/ui/MatchRail.tsx, src/ui/PositionDrawer.tsx, src/ui/Topbar.tsx, src/ui/DisclosureFooter.tsx, src/index.css. Source: working tree at the repository root (no git repo, no SHA available).

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Critical | src/ui/PositionDrawer.tsx:21-29 | scaledToDollarString treats scaled prices (10000 = $1.00) as cents (divides by 100), so entry/mark prices render 100x too large ($34.00 for a true $0.34) | Convert scaled to cents first (parseScaledToCents from src/data/source.ts:103, or parse_scaled(s) / 100n), then format cents; add a unit test at this boundary |
| High | src/ui/PositionDrawer.tsx:81-90 | Backdrop onClick={onClose} with no stopPropagation on the .drawer child: any click inside the drawer bubbles to the backdrop and closes the drawer | onClick on .drawer with e.stopPropagation(), or guard with event.target === event.currentTarget |
| High | src/ui/PositionDrawer.tsx:84 | aria-hidden="true" on the backdrop ancestor of the role="dialog" (line 92) hides the entire dialog from screen readers | Remove aria-hidden from the backdrop; keep aria-modal="true" on the dialog |
| Medium | src/ui/PositionDrawer.tsx:120-137 and src/index.css:433-448 | .drawer-kv .k and .drawer-kv .v selectors never used: dt/dd pairs render without those classes, key/value styling is dead, and .drawer-kv flex spreads all four pairs into one row | Render k/v spans (or restyle dt/dd) and make each row its own flex container |
| Medium | src/ui/PositionDrawer.tsx:59-73 | No focus trap and no focus restore to the invoking row on close (initial focus on close button only) | Trap Tab within the drawer, restore focus on unmount |
| Low | src/ui/PositionDrawer.tsx:22 | BigInt(s) bypasses the parse_scaled validation used for the same fields elsewhere | Use parse_scaled |
| Low | src/ui/PositionDrawer.tsx:44 | "match-pnl neutral" has no .match-pnl.neutral rule and diverges from MatchRail zero styling (bare "pos-pnl", MatchRail.tsx:73) | Define the modifier or drop it |
| Low | src/ui/PositionDrawer.tsx:85-89 | Redundant onKeyDown on a non-focusable backdrop; the window Escape handler (lines 63-73) already covers it | Delete the inline handler |
| Low | src/ui/PositionDrawer.tsx:158-162 | disputeSignal false and null both render "No dispute signal" although the contract marks null as unknown | Distinct copy for null |
| Low | src/App.tsx:18-24 and src/ui/MatchRail.tsx:54-60 | positionPnl duplicated; dollar-format helpers triplicated (MatchRail.dollars, PositionDrawer.centsToDollarString, PositionDrawer.scaledToDollarString) instead of reusing money.ts helpers | Hoist one formatter pair into domain/money |
| Low | src/index.css:4-16, src/main.tsx:1-9 | 2-space indent and single quotes against the 4-space convention requested for this phase | Normalize or document the repo convention (see HB-013) |
| Low | src/App.css (whole file) | Dead Vite scaffold styles referencing undefined tokens; never imported | Delete |
| Note | build and test | Reviewer session has no shell; npm run build and npm test not spot-verified | Run both before commit (HB-003) |

Passes: props wiring (App.tsx:117-133), bigint money totals (slate +$7.52 across 6 of 6 positions, 0 dropped), TS strict (no any, no non-null assertions in reviewed files), hooks rules and effect cleanup, stable list keys, em-dash and double-hyphen ban (ripgrep: 0 matches), snake_case money helpers, honesty copy in Topbar and DisclosureFooter, button-based position rows, focus-visible styles, prefers-reduced-motion.

Patterns for other agents: convert price formatters through the tested boundary helper (parseScaledToCents) instead of ad hoc division; never place role="dialog" inside an aria-hidden subtree; stopPropagation or target guards on modal backdrops. HB-013 occurrences incremented to 3: the C++ 4-space indent convention was carried into a TypeScript review checklist again.

## 2026-12-01 - Phase 2 Re-review: PositionDrawer fix pass

Verdict: PASS

All six targeted fixes verified in src/ui/PositionDrawer.tsx: scaledToDollarString converts scaled to cents first (line 22; hand-verified "3400" -> $0.34, "7100" -> $0.71, "10000" -> $1.00, size 2500 cents -> $25.00); backdrop click guard event.target === event.currentTarget (78-80); aria-hidden removed while role="dialog" aria-modal="true" retained (76-86); each key/value is its own div.drawer-kv with span.k and span.v (121-136, matches index.css:433-448); Tab trap on the drawer with focusables query and preventDefault when <=1 focusable (87-96); parse_scaled used (22, 70-71), zero PnL uses bare "match-pnl" (39), backdrop onKeyDown deleted, dispute three-state true/false/null (157-163). No new issues: no any, hooks deps correct, bigint-only money math, all class names resolve in index.css, no em dashes.

Residual findings (not blocking, carried or informational):

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low (residual from prior Medium) | src/ui/PositionDrawer.tsx:58-68 | Focus restore to the invoking row on close still not implemented (only the Tab trap half of the prior finding was addressed) | Capture the trigger element on open and refocus it on unmount |
| Info | src/ui/PositionDrawer.tsx:27-34 | centsToDollarString omits thousands grouping unlike format_cents_signed; dollar formatters still triplicated per prior Low finding | Hoist one formatter pair into domain/money |
| Info | src/ui/PositionDrawer.tsx:22 | Sub-cent scaled values truncate at cent display precision (for example "3450" -> $0.34) | Acceptable at cents precision; document if exact scaled display is ever needed |

Note: tsc clean, 22/22 vitest, vite build pass are orchestrator-reported and were not spot-verified (reviewer session has no shell access). Source reads of PositionDrawer.tsx, index.css, and money.ts were spot-verified directly.

## 2026-12-01 - Phase 3: Solana layer (provenance, verify, wallet) review

Verdict: FAIL

Scope: src/solana/provenance.ts, src/solana/verify.ts, src/solana/config.ts, src/solana/wallet.tsx, src/ui/VerifyCard.tsx, src/ui/WalletChip.tsx, scripts/record-provenance.ts, src/App.tsx, src/ui/Topbar.tsx. Source: working tree at the repository root (no git repo, no SHA available). npm test (41/41) is orchestrator-reported and was not spot-verified (review session has no shell).

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Critical | src/solana/verify.ts:63, 152 | getTransaction requested with encoding "json", but memo extraction assumes jsonParsed shape: json instructions carry programIdIndex and base58 data (Solana docs: "json returns compiled instructions with account indexes"; Solscan: json data is base58), so findMemoInstruction (line 152) never matches instr.programId and verifyOnchain against live tx 3JzDL...VTVeH always fails the "memo program" check; even past that, base64ToUtf8 (72-80, 115-126) misdecodes base58 data | Request encoding "jsonParsed" (spl-memo is server-parsed, parsed = memo string) or resolve programIdIndex via message.accountKeys and base58-decode instruction data |
| High | src/solana/verify.ts:159-221, src/ui/VerifyCard.tsx:34-40 | No binding between the verified memo and the displayed record: "record hash matches" is self-referential and no check compares marketId, outcome, source, timestamp to the rendered record, so a valid memo for a different market reports "Verified" | Pass the expected record into verifyLocal/verifyOnchain and fail when any memo field differs |
| High | src/solana/verify.ts (whole file) | Zero tests for verify.ts: the 41 passing tests cover money, grouping, provenance only, so the encoding mismatch survives | Add tests with a captured devnet getTransaction response (both encodings) for signature 3JzDL...VTVeH and verifyLocal negative cases |
| Medium | src/App.tsx:155-156 | provenanceSignature is proof.signature for every selected position regardless of market, so any market with a fixture provenance record would verify the mkt-ars-che-1 memo | Pass the signature only when selectedRecord matches proof.record.marketId, else null |
| Medium | src/solana/verify.ts:209-210 | prevHash null marks "chain link" as passing ("genesis") without requiring the memo priorHash to be GENESIS_HASH; the check is skipped exactly for the live demo record | Require priorHash === GENESIS_HASH when prevHash is null |
| Medium | scripts/record-provenance.ts:212-216 vs 9 | isDirectRun() keyed on the VITEST env contradicts the documented "import writeRecord() and call it directly" path: importing the module outside Vitest runs main(), sending a devnet tx and overwriting the proof file as an import side effect (HB-021 recurrence) | Split writeRecord into a side-effect-free module and keep CLI main in the entry file |
| Medium | src/App.tsx:3, tsconfig.app.json:26 | JSON import outside include ["src"] with no resolveJsonModule; standard TS fails tsc -b (TS2732). Not spot-verified (no shell in review session) | Run npm run build; add resolveJsonModule or move the proof under src/; typecheck scripts/ too |
| Low | src/solana/verify.ts:251-253 | "explorer" check always reports passed true, so failed runs mix "PASS explorer" into the failure list | Render the explorer link outside the check list |
| Low | src/solana/provenance.ts:160-162 vs src/solana/verify.ts:212 | chainLink() duplicated by the inline comparison in localChecks | Reuse chainLink |
| Low | src/solana/config.ts:16, src/ui/VerifyCard.tsx:42-43 | Unencoded signature interpolated into explorer href; raw exception strings rendered in the verify card (HB-015-adjacent) | encodeURIComponent(signature); map known errors to friendly copy |
| Low | src/ui/WalletChip.tsx:92-109 | Paste input has no Enter/form submit and accepts any string without base58 validation | Form submit or Enter handler; validate address shape |
| Info | src/App.tsx:111-125 | Fixture provenance record for mkt-ars-che-1 (source "fixture-replay", priorHash a3f5...) is silently shadowed by the proof record | Document precedence or align records |

Passes: hash chain integrity (pure JS SHA-256 recomputation of the canonical payload reproduces pinned recordHash 55d3aea969d422a693d87a88fdfd5174be527873ec9cc86bc459579293af9ac4 and regenerates the live memo byte for byte, FIPS "abc" sanity vector first), memo round trip tests (provenance.test.ts), bigint-only money paths (VerifyCard renders no money; Topbar uses format_cents_signed with bigint), no private key material in src/ and driver keypair gitignored (.gitignore:27-28), no signing in UI paths (walletWithoutSigner plugin; node_modules typetests confirm no signer or identity subscription), no eval or DOM injection, TS strict with no any and no non-null assertions in reviewed files, hooks order and effect cleanup (App boot effect cancellation, useSyncExternalStore with stable subscribe), VerifyCard aria-live polite and disabled-while-running button, WalletChip aria-labels on input and buttons, 4-space indent in all reviewed files, em-dash and double-hyphen ban (ripgrep 0 matches in ts, tsx, md).

Patterns for other agents: match the RPC encoding to the decoder shape (json = programIdIndex + base58; jsonParsed = programId + parsed) before writing extraction code; a self-hash recomputation proves memo integrity but never proves the memo matches the data on screen, so bind the two explicitly; run-guards keyed on runner environment heuristics (argv, VITEST) fail one invocation mode or the other, so split the CLI entry from the importable module. HB-013 occurrences now 4 (the Phase 2 review claimed an increment to 3 that never landed in the file; the "4-space TS/TSX" checklist item in this phase's spec is the recurrence). HB-021 occurrences now 2 and escalated (run-guard assumption recurred in the same script).

### 2026-12-01 - Phase 3 Re-review: verify fix pass (F1 through F7)

Verdict: PASS

Scope: claimed fixes F1 to F7 plus new-issue scan. Source: working tree at the repository root (no git repo, no SHA available). tsc, vitest (57/57), and vite build are orchestrator-reported and were not spot-verified (review session has no shell). Fix verification was done by source reads with line references.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/ui/VerifyCard.tsx:34 | chain link check is self-referential in the UI path: prevHash is derived from the same displayed record's priorHash, so chainLink always passes; only the memo-record binding is meaningful there | Accept as inherent single-record design, or verify against an independently stored previous hash |
| Low | src/solana/config.ts:16, 23 | signature and address still interpolated into explorer URLs without encodeURIComponent (original Low, not claimed fixed in this pass) | encodeURIComponent on the interpolated segment |
| Low | src/ui/VerifyCard.tsx:92 | friendly "verify could not run" wrapper added, but the raw exception message is still rendered verbatim | map known error strings to friendly copy |

Fix verification: F1 PASS (verify.ts:70 requests encoding "jsonParsed"; extraction covers parsed string 151-155, base64 136-149, value-tag tuples 173-183, programIdIndex via accountKeys 202-220, base58 fallback 89-124; request body pinned in verify.test.ts:367). F2 PASS (pinned signatures verify.ts:362-366 and 381-385; five-field binding 295-318). F3 PASS (verify.test.ts, 16 tests: 10 verifyLocal, 5 verifyOnchain, 1 base58 helper). F4 PASS (App.tsx:157-160). F5 PASS (verify.ts:330-338 "expected genesis" detail, chainLink reused at 340). F6 PASS (provenanceWriter.ts side-effect free; record-provenance.ts:28 unconditional main().catch, no environment guard). F7 PASS (explorer pseudo-check removed; VerifyCard renders explorerUrl as a link at 73-84; friendly error copy at 92; chainLink reused).

Patterns for other agents: regression tests that pin the outgoing RPC request body are the durable defense against request-shape and decoder-shape mismatches; keep them whenever an HTTP boundary is introduced.

---

## 2026-12-01 - Phase 5a: schema v2 + futures grouping + drawer enrichment review

Verdict: FAIL

Scope: uncommitted working tree at the repository root on HEAD 28ba24f0d3c6473a40048b671854229ffd79a2e5. tsc -b clean and vitest 70/70 run by delegated tester session (verbatim output captured; not re-run in review session).

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Medium | docs/architecture.md:21, 25 | Precedence doc contradicts implementation: arch doc says "PROP falls back to tournament or Unmatched" and "Unmatched ... for positions with no match and no tournament", but grouping.ts:45-57 and grouping.test.ts:270-290 route every non-FUTURES row by match rules only, so a PROP with a tournamentId and no match is unmatched (HB-004 recurrence) | Restate architecture.md to match grouping.ts: FUTURES with non-empty tournamentId buckets by tournament even with a matchId; everything else follows match rules |
| Medium | src/App.tsx:95-109, src/ui/MatchRail.tsx:99, 101 | Known gap, 5d integration point: totalPnl iterates groups + unmatched but not tournamentGroups, and MatchRail renders only groups + unmatched (its empty-slate check at 101 also misfires for a futures-only slate). Fixture has zero FUTURES rows today (fixtureV2.test.ts:53-57 pins this), so no live miscalculation, but the first futures row silently vanishes from both PnL total and UI | 5d must consume tournamentGroups in totalPnl, MatchRail, and the empty-slate condition |
| Low | src/ui/PositionDrawer.tsx:95-98, 151-156 | showBetSection uses !== undefined so an empty-string marketQuestion renders a blank Question row | Treat empty or whitespace-only strings as absent |
| Low | src/ui/PositionDrawer.tsx:169-174 | Max payout row is gated behind enrichment presence though it is always computable from sizeCents | Render the row unconditionally or document the gate |

Passes: partition invariant preserved (grouping.ts:68-99 routes each position exactly once; grouping.test.ts:364-397 asserts exactly-once across all three buckets), FUTURES edges covered (missing and empty tournamentId to unmatched, precedence over matchId both directions, tournamentId ignored for non-FUTURES: grouping.test.ts:212-290), schema back-compat (optional fields source.ts:64-70; fixtureClient.ts:56-59 spread passthrough; legacy-shaped rows in makePosition flow through grouping and drawer unharmed), drawer condition logic correct for defined values (PositionDrawer.tsx:95-102, 148-176), TS strict clean (npx tsc --noEmit exit 0), conventions clean (4-space TS/TSX, zero em/en dashes in the repo and docs/ per ripgrep), tests meaningful not tautological (edge cases, non-mutation, legacy rows, exactly-once accounting).

Patterns for other agents: when a domain module and an architecture doc both describe routing precedence, one sentence in the doc can outlive a rewrite of the module; diff doc claims against the rewritten function, not against the previous doc. HB-004 occurrences now 16. HB-013 occurrences now 5 (the Phase 5a delegation again asked for "4-space TS/TSX" conventions in a TypeScript review).

### 2026-12-01 - Phase 5a re-review

Re-review of the three Phase 5a fix items. Verdict: PASS (all three confirmed).

| Item | Verdict | Evidence |
|------|---------|----------|
| architecture.md precedence restated | Fixed | docs/architecture.md:21, 25 match grouping.ts:68-99 exactly: FUTURES with non-empty tournamentId to tournament bucket first (even with matchId), FUTURES missing/empty tournamentId to Unmatched, non-FUTURES follow matchId rules only with tournamentId ignored and no tournament fallback |
| Drawer blank-value handling | Fixed | PositionDrawer.tsx:60-61 nonBlank helper; applied at :98-100; blank question/resolvesWhen rows skipped (:152-169); "What you are betting on" section unconditional with Max payout always rendered (:150-176); showBetSection removed (0 grep hits in the repo) |
| 5d gap remains documented-only | Confirmed accepted state | App.tsx:95-109 totalPnl iterates groups + unmatched only; MatchRail.tsx:99 destructures groups + unmatched only; fixture slate-soccer-3matches.json has zero FUTURES rows (all 6 rows MATCH_RESULT). No half-fix; deferred to Phase 5d as agreed |

## 2026-12-01 - Phase 5b: StatsSource + Match Story xG deep dive review

Verdict: PASS

Scope: uncommitted working tree at the repository root on HEAD 97bd9c2. tsc clean, 111/111 vitest, vite build, and 11/11 site pass are orchestrator-reported and were not spot-verified (review session has no shell). Source reads were spot-verified directly; integer math was spot-verified by running the transcribed algorithms in a JS runtime (9/9 formatScaledXg vectors including negatives and truncation, xgSharePct, yMaxScaledFor).

Residual findings (not blocking):

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/data/fixtureStatsClient.ts:73-101, 165 | Load validation checks top-level shapes only; TeamStats and XgPoint field types are unvalidated, so a malformed bundled entry would pass load and throw in render (BigInt at MatchStory.tsx:52) outside the App.tsx:88 stats catch and crash the app (no error boundary) | Validate scaled strings as /^-?[0-9]+$/ in describeEntryProblem or add a render error boundary |
| Low | src/index.css:697-705 | Dead rule .xg-team-key .dot; XgChart.tsx:331-361 renders inline styled aria-hidden spans instead (dead-selector pattern from the Phase 2 review) | Use the class in XgChart or delete the rule |
| Low | src/ui/MatchRail.tsx:161-172 | Toggle carries aria-expanded but no aria-controls, and the MatchStory panel has no id to reference | Add id on the panel and aria-controls on the button |
| Low | src/data/__tests__/fixtureStats.test.ts:169-178 | GOAL event count vs slate scoreline asserted in total only; per-team split (events grouped by team vs score.a and score.b) is untested | Assert per-team goal counts |
| Info | src/data/statsSource.ts:33 | Contract field XgEvent.minuteLabel is never rendered (XgChart shows event.label) nor tested | Drop from the contract or render it |
| Info | src/ui/MatchStory.tsx:36-38 | xgSharePct integer truncation makes bar widths sum to 99.99 in asymmetric cases (19200 vs 7300) | Cosmetic; give the rounding remainder to home if exact 100 is wanted |

Passes: integer math discipline (formatScaledXg BigInt only, statsSource.ts:74-83; possession BigInt, MatchStory.tsx:52-53; all display values stay on formatScaledXg), geometry-only Number() conversions documented (XgChart.tsx:46-53 scaledToNumberForPixels; MatchStory.tsx:11-14, 23-27, 54-55), series and label consistency (team A maps to home series at XgChart.tsx:265 and MatchStory.tsx:68-69, finals equal xgScaled per fixtureStats.test.ts:112-123, GOAL totals match scoreline per fixtureStats.test.ts:169-178), stats failure never breaks cockpit load (App.tsx:77-92 nested try/catch, silent empty map, loadError untouched), TS strict no any (grep clean except pre-existing main.tsx:6 scaffold), hooks rules (MatchRail.tsx:105 useState before the early return at 107), a11y (aria-expanded MatchRail.tsx:164, role img plus aria-label with sourceLabel XgChart.tsx:169-170, empty states XgChart.tsx:163 and MatchStory.tsx:45), CSS class resolution (all used classes defined at index.css:565-712 and 759-780), conventions (4-space TS/TSX, zero em or en dashes per ripgrep), honesty labels ("modeled xG, fixture data" in all three fixture sourceLabels at stats-soccer-3matches.json:38, 72, 102, chart caption XgChart.tsx:363, aria-label XgChart.tsx:170, pinned by fixtureStats.test.ts:206-214 and XgChart.test.tsx:47-49), tests meaningful (non-mutation, monotonicity, cross-fixture checks, truncation semantics, error path).

Patterns for other agents: bundle-shipped fixture data that is parsed with BigInt at render time needs field-level validation at load or an error boundary, because the best-effort load try/catch cannot catch render throws. HB-013 occurrences now 6 (the Phase 5b delegation again asked for "4-space TS/TSX" conventions in a TypeScript review; incremented in hardening-backlog.md).

## 2026-12-01 - Phase 5c: discovery strip + slate exposure review
Verdict: FAIL
| Severity | File:Line | Issue | Fix |
| Medium | DiscoveryStrip.tsx:62 vs index.css:800 | discovery-foot class has no rule; .discovery-meta defined unused (dead-selector recurrence) | Rename to discovery-meta |
| Low | discovery.ts:89-92 | "disclosed verbatim" comment exceeds actual tooltip disclosure (cap 3 and held exclusion missing) | Align comment or tooltip |
| Low | discovery.ts:62, 79 | Rationale strings show raw tournamentId and say "follow" for a holdings-derived rule | Label lookup; "hold positions on a match involving X" |
| Low | DiscoveryStrip.tsx:15-21 | Duplicated dollar formatter; negative scaled input mangled | Reuse money.ts formatter |
Passes: spec conformance (assignment, ranking, exclusions, limit), exposure invariant with hand-computed tests, advice-language scan clean, TS strict, render-body compute acceptable, eager JSON import safe. HB-004 occurrences now 18 (comment drift recurrence). Dead-selector pattern now 3 occurrences.

### Phase 5c re-review (2026-12-01)

Verdict: PASS

| Severity | File:Line | Issue | Fix | Status |
| Medium | DiscoveryStrip.tsx:65 vs index.css:800 | Class renamed to discovery-meta, matching the CSS rule | Renamed | Verified |
| Low | DiscoveryStrip.tsx:15-24 | scaledToDollar now sign-first: neg flag, abs math, "-$0.55" from "-5500" | Fixed inline (bigint only) | Verified |
| Low | discovery.ts:63, 82 | HOLDS_TOURNAMENT uses tournamentLabel(tournamentId); HOLDS_TEAM reads "Because you hold positions on a match involving {team}" | Fixed | Verified |
| Low | discovery.ts:93 | JSDoc now states the UI discloses ranking order and the no-cold-suggestion rule only | Comment aligned | Verified |
| Note | grouping.ts:46-48 | tournamentLabel head-segment matching: "ucl-2027" maps to "Champions League", unknown heads pass through raw | grouping.test.ts:311-332 and discovery.test.ts:187,210 pins updated | Verified |

Recurring patterns: dead-selector (3 occurrences) and comment drift (HB-004) remain open in the hardening backlog; both were avoided in this fix pass.

## 2026-12-01 - Phase 5d: futures rail + implied chips + manual entry review

Verdict: PASS

Scope: uncommitted working tree at the repository root on HEAD 78eb36d. Money math spot-verified by re-executing the transcribed algorithms in a JS runtime: totalPnl 752+20=772 (+$7.72), exposure 11355+3175=14530 ($145.30), implied 71/29 width 71, converter vectors correct.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | App.tsx:48, MatchRail.tsx:62, FuturesRail.tsx:36 | Helper duplication recurrence: positionPnl x3, dollars x2, shortMarketLabel x2 | Hoist into domain/money |
| Low | ManualEntryForm.tsx:9-20, 157 | Inline inputStyle duplicates .manual-input (inline wins); .badge-devnet reused for a toggle button | Drop inline style; own toggle class |
| Low | ManualEntryForm.tsx:27,47 | Exported converters and FuturesRail/implied/manual flow have no unit tests | Add converter unit tests in hardening pass |
| Info | MatchRail.tsx:203-210 | Implied chip anchors on positions[0]; pct truncates to whole percent while bar keeps decimals | Label with anchor question or accept |

Passes: totalPnl three-bucket loop closes the 5a gap, manual merge exactly-once via effectivePositions, exposure includes manual and futures, implied BigInt pct with geometry-only width and title disclosure, manual entries labeled unverified three ways plus session-only honesty note, futures-only guards, fixtureV2 6+2 split pins, test-site numbers consistent, TS strict clean, hooks order correct, all new CSS classes resolve, zero dashes.

Patterns: dollar-formatter duplication flagged in Phase 2 and 5c recurred a third time (FuturesRail carries its own copy); hoisting formatters into domain/money becomes a deterministic checklist item. HB-013 occurrences now 7.

## 2026-12-01 - Phase 5g: game night board (form guide, season stats, market lines) review

Verdict: PASS

Scope: uncommitted working tree at the repository root on HEAD 8daf857 (programs/, Anchor.toml, Cargo*, target/, rust-toolchain.toml excluded as Phase 5e). tsc clean, 145/145 vitest, build green, site 11/11, and the visual probe are orchestrator-reported and were not spot-verified (review session has no shell). Money and percent math spot-verified by re-executing the transcribed algorithms in a JS runtime: all three moneyline triples and totals sum to 10000, pct() renders 5400/2600/2000 as 54%/26%/20% and 5100/4900 as 51%/49% matching the probe, and every season record satisfies wins+draws+losses = 14 and points = 3*wins+draws.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/ui/MatchRail.tsx:32-41 vs src/ui/MatchStory.tsx:45-54 | renderForm duplicated across the two components (outputs are consistent: oldest first left to right, "form-cell win/draw/loss"); new instance of the HB-027 helper-duplication pattern | Hoist renderForm alongside the money formatters in the HB-027 hardening pass |
| Low | src/data/__tests__/fixtureStats.test.ts (5g block) | Schema optionality is implemented but unpinned: no test constructs a stats row without season/lines and asserts load succeeds (describeEntryProblem, fixtureStatsClient.ts:87-115, correctly does not require them) | Add a legacy-row load test in the hardening pass |
| Low | src/data/__tests__/fixtureStats.test.ts:387-431 | Copy isolation mutates season only; nested lines.moneyline/total reference separation is checked by top-level identity alone, so a shallow lines copy would pass | Mutation-assert one lines nested field |
| Info | src/ui/MatchRail.tsx:35 | renderForm classifies any non W/D letter as "loss"; the fixture is pinned to /^[WDL]{5}$/ by tests but load validation does not enforce it | Acceptable for bundled fixtures; validate at load if a live adapter arrives |

Passes: BigInt-only percent rendering (pct MatchRail.tsx:44-46, implied pct 226-227; Number() conversions are CSS geometry only and commented at 228-229 and MatchStory.tsx:69-72), honesty (title "Venue prices, not predictions" MatchRail.tsx:265, implied title 233, no advice language, "odds" appears only in a scaling doc comment statsSource.ts:47), schema optionality (statsSource.ts:84-86 optional; UI guards stats?.season and stats?.lines MatchRail.tsx:252, 264 and season !== undefined MatchStory.tsx:206; legacy rows pass load), HB-029 copy isolation fixed (fixtureStatsClient.ts:57-70 fresh season/lines objects with primitive leaves; the isolation test asserts fixed behavior with restore, fixtureStats.test.ts:387-431), TS strict (no any or non-null in scope; only pre-existing main.tsx:6), CSS resolution (form-* index.css:959-966 and 975, mb-* 968-970, market-board 967, season-* 971-974; mobile 1026, 1057-1063), test quality (23 5g tests: field sets, WDL regex, record and points formulas, 10000 sums, line format, copy pass-through and isolation, cross-fixture), conventions (4-space TS/TSX, zero em or en dashes per ripgrep).

Patterns: nested optional fields added to a copied fixture shape need both the copy extension and a mutation test at the deepest level. HB-027 occurrences now 4 (renderForm duplication in this phase; hardening-backlog.md incremented).

## 2026-12-01 - Phase 5e: Anchor resolution program + client + verify UI review

Scope: uncommitted working tree at the repository root on HEAD 4c31011 (programs/resolution_record, scripts/append-anchor-record.ts, fixtures/anchor-proof.json, src/solana/anchorRecord.ts, src/ui/VerifyCard.tsx, src/solana/__tests__/anchorRecord.test.ts). Verdict: PASS. Discriminators spot-verified with an independent pure-JS SHA-256 (initialize afaf6d1f0d989bed, append_record 4aa93e1b2f205f4c, matching the writer's sha256("global:<name>")[:8] construction); the 80-byte decode path re-executed against a canned buffer (zero authority renders as 111...1 equal to the writer's ZERO_PUBLIC_KEY, count 1 little-endian, hash prefix 63ca); program_autofixer returned zero issues. Devnet RPC fetch was denied in the review runtime, so on-chain state is not spot-verified here and rests on the orchestrator's independent curl decode and the successful writer run.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/solana/anchorRecord.ts:258-266 | "authority is a pubkey" check is a 32 to 44 character length heuristic that passes for every 32-byte value (spot-check: a sample nonzero authority encodes to 43 chars), so the chain head authority is never bound to the trusted driver even though fixtures/anchor-proof.json carries authorityBase58 | Compare head.authorityBase58 against the expected driver authority from the proof file and rename the check accordingly |
| Low | programs/resolution_record/src/instructions/initialize.rs:13 | Singleton seeds [CHAIN_HEAD_SEED] make initialize first-come-first-served: a front-runner could seize authority, and dust sent to the PDA before init can break the init_if_needed create path. Accepted risk for a devnet demo whose head is already initialized and locked to the driver | Document as accepted risk in docs/architecture.md; no code change needed for the demo |
| Low | scripts/append-anchor-record.ts:153 vs src/solana/anchorRecord.ts:123 | Layout length tolerance differs: script parseChainHead accepts >= 80 bytes, client decodeChainHead requires exactly 80 | Align both to exactly 80 |
| Low | src/ui/VerifyCard.tsx:81 | Static line "Anchor chain head: count 1, ..." displays fixture values under wording that reads as live chain state | Label as read from the proof file |
| Low | scripts/append-anchor-record.ts:64-73 and src/ui/VerifyCard.tsx:11-20 | AnchorProof interface duplicated across script and UI instead of a shared type (HB-027 family duplication) | Hoist to a shared module |

Confirmed: init_if_needed guard is race-safe (Solana write locks serialize chain_head updates and the handler is atomic; a losing concurrent initialize observes a non-default authority and aborts) and valid (an authority is always a signer key, which Pubkey::default() cannot be). Account space 8+32+8+32 = 80 correct. Instruction account ordering matches the TS writer for both instructions. append_record authority enforcement tested with state-unchanged assertions (chain_test.rs). Driver keypair gitignored and never logged. Memo remains the primary verdict with Anchor presented second (VerifyCard.tsx:95-96 then 124-125). No em dashes in any in-scope file. Test quality good: 3 LiteSVM tests and 11 vitest cases cover the no-throw contract and both custom errors; the only gaps are append-before-initialize and a front-run initialize scenario.

Patterns for other agents: a length-range "is a pubkey" heuristic is decorative verification; bind identities to known expected values instead. HB-027 occurrences suggested 5 (AnchorProof interface duplication).

## 2026-12-02 - Events wave: events timeline + stat-bar flex fix review
Verdict: PASS. Scope: uncommitted working tree on HEAD dbbd94c (index.css, statsSource.ts, stats-soccer-3matches.json, MatchEvents.tsx, MatchStory.tsx, MatchRail.tsx, XgChart.tsx, MatchEvents.test.tsx, fixtureStats.test.ts). GOAL-vs-replay invariant and clock parsing spot-verified by JS re-execution; tsc, 198/198 vitest, build, site probe orchestrator-reported.
| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | MatchRail.tsx:83 | "45+2'" parses to 45; stoppage events at minute 46+ would hide at their own clock; edge untested | Add "+N" parsing or pin the contract |
| Low | fixtureStats.test.ts:172-186 | GOAL invariant total-only; per-team split untested (5b residual persists) | Assert per-team counts |
| Info | fixtureStats.test.ts:63-76 | Copy test truncates events array but never mutates an event object (client does deep-copy) | Mutate one event field |
Passes: stat-bar root cause (circular % width fixed by flex:1 1 auto), chart filter completeness, clock-only replay semantics, honesty via sourceLabel context, TS strict, full events-* CSS resolution incl. mobile, meaningful tests, 4-space and zero-dash conventions.

## 2026-12-07 - Unreviewed Wave Notice (Commits 3816118 through 072c734)

Scope: Dec 3 to 7 additions (`api/*`, `liveClient.ts`, `espnBoard.ts`, `espnStatsClient.ts`, `polymarketDiscovery.ts`, `polymarketPositions.ts`, `csvImport.ts`, `useLivePolling.ts`, `heliusPositions.ts`, `heliusWs.ts`, `FeedStatusBar.tsx`, `LiveSoccerBoard.tsx`, `ImportPositionsPanel.tsx`, `OnChainHoldings.tsx`, `SearchFilterBar.tsx`, `ForecastsTicker.tsx`, `ToastStack.tsx`, `GlassCursor.tsx`, `hud.css`, and the Liquid Glass 3-column bento layout updates).

Status: NOT YET REVIEWED by a formal `04-code-reviewer` pass.

Pre-submission smoke-check checklist before Dec 8 4:00pm ET:

1. Verify `https://halftime-kris-74da.vercel.app` loads cleanly with 0 console errors and 0 page errors in both Demo Slate and Live Soccer Board views.
2. Verify Vercel serverless proxy fallback behavior when `HELIUS_API_KEY` or `JUPITER_API_KEY` is absent or rate-limited (graceful fallback badge, no unhandled rejections).
3. Verify mobile responsiveness (`390x844`) across the new `SearchFilterBar`, `FeedStatusBar`, `LiveSoccerBoard`, `FuturesRail`, and `ImportPositionsPanel` components.

## 2026-12-07 - Phase 6: Stale-artifact and submission-hygiene inventory

Verdict: FAIL at HEAD 2239a46, remediated in 2c420f4 (meta-docs moved into app root, stale probe scripts removed, gitignore hardened). Read-only inventory; evidence from tracked-set greps and reference sweeps.

| Severity | Issue | Fix |
|----------|-------|-----|
| Must fix | README and architecture.md listed deleted capture-screenshots.mjs | Removed from both listings |
| Must fix | docs/PLAN.md demo script scheduled pm-AMM wow-moment; contradicts decisions.md section 1 (bounty dropped) | Superseded-by notes added |
| Should fix | docs/tests.md linked uncommitted runtime screenshots under screenshots/test/ | Relabeled as runtime artifacts, gitignored |
| Should fix | Generated test/capture PNGs not ignored in screenshots/ | screenshots/test/ and live-board-fullpage.png added to .gitignore |
| Should fix | Tracked probe-cards*.mjs scratch files | git rm in 2c420f4 |
| Should fix | No root README for GitHub landing | Resolved by re-root: product README becomes repo root README |
| Nice to have | Root .gitignore lacked *.local, target/, keypair variants | Patterns merged into .gitignore (now repo root) |

Recurring patterns: (1) scripts inventory drifting from reality in docs; (2) generated artifacts written into tracked directories without ignore rules.
