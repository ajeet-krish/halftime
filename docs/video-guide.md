# Halftime Launch Video Guide (Apple Liquid Glass Style)

Last updated: 2026-12-07

Target length: 2:45 to 3:00 (16:9, 60fps). Designed for Loom, X, and the Solana Perps and Prediction Markets Hackathon submission (deadline Dec 8, 2026, 4:00pm ET).

## 1. Apple Liquid Glass Visual Grammar

Halftime already ships a Liquid Glass 3-column bento UI (`index.css`, `hud.css`, `GlassCursor`, View Transitions). Your launch video should mirror that exact material language so the product and the edit feel like one unified system:

- **Translucent depth and specular edges:** Place your browser capture inside a dark ambient canvas (`#06090f` to `#0c1322`) with a slow, subtle radial light drift behind it. Avoid flat white or harsh neon borders.
- **Spring-physics pacing:** Every zoom, pan, and card transition should use a fast ease-out with a soft settle (`cubic-bezier(0.22, 1, 0.36, 1)` or Screen Studio's default spring). Never use linear pans or abrupt hard cuts mid-thought.
- **Kinetic SF-style typography:** Use clean sans-serif titles (SF Pro Display / Inter, tight tracking `-0.02em`), 3 to 6 words per card, centered over a frosted glass pill or dark vignette.
- **Tactile cursor choreography:** Move the cursor smoothly in deliberate arcs, pause 250ms before clicking so the viewer sees the hover glow (`GlassCursor`), and let the View Transition card expansion breathe for a full beat.
- **Generous breathing room:** Leave 15% to 20% padding around the browser frame so rounded corners, subtle drop shadows, and glass reflections read clearly.

## 2. Recording Setup (Zero-Budget Pro Stack)

1. **Display and browser setup:**
   - Set browser viewport to `1440x900` or `1280x720` at `125%` zoom so text, PnL cents, and badges are legible even in a small embed player.
   - Hide bookmarks bar, extensions, and OS notifications (enable Do Not Disturb).
   - Open `https://halftime-kris-74da.vercel.app` (or local `npm run dev` with `.env.local` keys if showing live Helius/Jupiter feeds).
   - Use `?static=1` ONLY for static feature close-ups; start on the default URL without `?static=1` for Shot 2 so the 10-tick replay and Arsenal 71' goal happen live on camera.
2. **Capture tools:**
   - **Fastest (macOS):** Screen Studio (automatic spring-physics cursor zoom, smooth cursor smoothing, rounded frame, and dark ambient wallpaper out of the box).
   - **Free / Full Control:** OBS Studio (60fps, 1440p or 1080p, lossless/high-bitrate MP4) + DaVinci Resolve, Final Cut Pro, or CapCut for spring keyframes and frosted glass callout pills.
3. **Audio setup:**
   - Record voiceover separately in a quiet room (or with Voice Isolation / Krisp). Speak at a calm, confident pace (~130 words per minute).
   - Add an understated electronic pulse / ambient synth bed at `-20 dB` under the voiceover, plus subtle UI click/whoosh foley on View Transition expansions.

## 3. Shot-by-Shot Storyboard (2:45 to 3:00, All Features)

| Time | Visual on Screen | Feature Highlighted | Voiceover / On-Screen Callout |
| :--- | :--- | :--- | :--- |
| 0:00 to 0:20 | Dark Liquid Glass title card: *"Prediction markets solved liquidity. They forgot match day."* Cut to full Halftime hero reveal. | Problem framing + Liquid Glass 3-column bento UI | "On a Saturday afternoon, you hold six positions across three matches. Venues group by category and pro ticks. Halftime gives you one match-day cockpit." |
| 0:20 to 0:50 | **Demo Slate** view. Watch the 10-tick deterministic replay run: Arsenal scores at 71', marks update, sticky score strip + slate PnL (`+$7.52`) + exposure line recompute in exact cents. | Match-grouped live PnL, `bigint` cents math, sticky score strip, exposure pills | "Every position is grouped under its match. When Arsenal scores at 71 minutes, marks move and your PnL updates in exact integer cents, zero floats." |
| 0:50 to 1:15 | Click a match card to trigger the **View Transition** expansion. Hover the **Match Story** telemetry grid, cumulative `XgChart`, `MatchEvents` timeline, form guide, and venue lines board. | View Transitions, Match Story, modeled xG chart, events timeline, form + lines | "Click any match to expand Match Story: cumulative modeled xG, minute-by-minute events, recent form, and venue lines, honestly labeled as venue prices, not predictions." |
| 1:15 to 1:45 | Click a position row to open `PositionDrawer`. Show "What you are betting on", verbatim criteria, dispute badge (0.38% / 13.9%), then click **Verify record** in `VerifyCard`. Show all 10 live PASS checks + Solana Explorer link. | Resolution transparency + double on-chain verify (SPL Memo + Anchor `ChainHead` PDA) | "Roughly 1 in 8 disputed Polymarket markets flips outcome. Halftime quotes resolution criteria verbatim and lets you verify both our devnet SPL Memo hash chain and Anchor ChainHead PDA in one click." |
| 1:45 to 2:10 | Toggle to **Live Soccer Board** in `Topbar`. Show live ESPN matches paired with Polymarket markets, expand one match for on-demand possession and shots stats, use `SearchFilterBar` (league pills, live-only), hover `FeedStatusBar` pills and `ForecastsTicker`. | Live Soccer Board, ESPN on-demand stats (possession & shots), Search/Filter, Feed health, Forecasts ticker | "Switch to Live Soccer Board for today's ESPN fixtures paired with live Polymarket odds, on-demand possession and shots telemetry, and real-time feed health across Helius, ESPN, Polymarket, and Jupiter." |
| 2:10 to 2:35 | Scroll smoothly to Liquid Glass `FuturesRail` (expand YES/NO), `DiscoveryStrip` ("no link, no suggestion"), `WalletChip` paste fallback + `OnChainHoldings` (Helius devnet SPL scan), `ImportPositionsPanel` (Polymarket / CSV), and `ManualEntryForm`. | Futures rail, rules-based discovery, read-only Helius SPL holdings & WS, Polymarket/CSV import, manual entry | "Track tournament futures, explore rules-based suggestions tied only to what you hold, scan any Solana wallet read-only via Helius, or import Polymarket and CSV positions." |
| 2:35 to 2:55 | Zoom out to full cockpit + `DisclosureFooter`. End card with live URL (`halftime-kris-74da.vercel.app`) and GitHub repo. | Honest disclosures, devnet play money, read-only posture | "Halftime is the game-day layer on Solana: read-only, devnet play money, zero custody, and built so fans actually come back next Saturday." |

## 4. Editing and Export Checklist

- [ ] Zoom keyframes (`1.15x` to `1.35x`, `0.45s` spring ease-out) on: (1) Arsenal 71' goal + PnL ticker, (2) `XgChart` + `MatchEvents`, (3) `VerifyCard` 10 PASS lines, (4) `LiveSoccerBoard` stats + `FuturesRail` YES/NO expand.
- [ ] Frosted glass lower-third callout pills (`backdrop-filter: blur(16px)`, 1px white/15% border) kept to 3 to 5 words max.
- [ ] Zero em dashes or hype claims ("official data", "win more", "AI") in title cards or voiceover.
- [ ] Export at `1920x1080` or `3840x2160`, `60fps`, `H.264` MP4, upload to Loom (add link to `halftime/README.md`) and attach to the hackathon submission before Dec 8, 4:00pm ET.
