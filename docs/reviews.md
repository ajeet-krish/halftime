# Halftime Reviews

Last updated: 2026-12-01

## 2026-12-01 - Phase 2: Cockpit UI (React/TSX) review

Verdict: FAIL

Scope: src/App.tsx, src/ui/MatchRail.tsx, src/ui/PositionDrawer.tsx, src/ui/Topbar.tsx, src/ui/DisclosureFooter.tsx, src/index.css. Source: working tree under halftime/ (no git repo, no SHA available).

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

Scope: src/solana/provenance.ts, src/solana/verify.ts, src/solana/config.ts, src/solana/wallet.tsx, src/ui/VerifyCard.tsx, src/ui/WalletChip.tsx, scripts/record-provenance.ts, src/App.tsx, src/ui/Topbar.tsx. Source: working tree under halftime/ (no git repo, no SHA available). npm test (41/41) is orchestrator-reported and was not spot-verified (review session has no shell).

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

Scope: claimed fixes F1 to F7 plus new-issue scan. Source: working tree under halftime/ (no git repo, no SHA available). tsc, vitest (57/57), and vite build are orchestrator-reported and were not spot-verified (review session has no shell). Fix verification was done by source reads with line references.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/ui/VerifyCard.tsx:34 | chain link check is self-referential in the UI path: prevHash is derived from the same displayed record's priorHash, so chainLink always passes; only the memo-record binding is meaningful there | Accept as inherent single-record design, or verify against an independently stored previous hash |
| Low | src/solana/config.ts:16, 23 | signature and address still interpolated into explorer URLs without encodeURIComponent (original Low, not claimed fixed in this pass) | encodeURIComponent on the interpolated segment |
| Low | src/ui/VerifyCard.tsx:92 | friendly "verify could not run" wrapper added, but the raw exception message is still rendered verbatim | map known error strings to friendly copy |

Fix verification: F1 PASS (verify.ts:70 requests encoding "jsonParsed"; extraction covers parsed string 151-155, base64 136-149, value-tag tuples 173-183, programIdIndex via accountKeys 202-220, base58 fallback 89-124; request body pinned in verify.test.ts:367). F2 PASS (pinned signatures verify.ts:362-366 and 381-385; five-field binding 295-318). F3 PASS (verify.test.ts, 16 tests: 10 verifyLocal, 5 verifyOnchain, 1 base58 helper). F4 PASS (App.tsx:157-160). F5 PASS (verify.ts:330-338 "expected genesis" detail, chainLink reused at 340). F6 PASS (provenanceWriter.ts side-effect free; record-provenance.ts:28 unconditional main().catch, no environment guard). F7 PASS (explorer pseudo-check removed; VerifyCard renders explorerUrl as a link at 73-84; friendly error copy at 92; chainLink reused).

Patterns for other agents: regression tests that pin the outgoing RPC request body are the durable defense against request-shape and decoder-shape mismatches; keep them whenever an HTTP boundary is introduced.
