import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const halftimeDir = join(scriptDir, "..");
const screenshotDir = join(halftimeDir, "screenshots", "test");
const appUrl = "http://localhost:5173/?static=1";

const VERIFY_LEDGER_TIMEOUT_MS = 10000;
const LOAD_TIMEOUT_MS = 5000;

/** Numbered check results, printed in numeric order at the end. */
const results = new Map();

/** Every console message seen during the run, for the summary. */
const consoleLines = [];

/** Uncaught page exceptions seen during the run. */
const pageErrors = [];

/** Timestamp of the previous record call, used for per check durations. */
let lastRecordAt = Date.now();

function record(id, verdict, evidence) {
    const now = Date.now();
    const durationMs = now - lastRecordAt;
    lastRecordAt = now;
    results.set(id, { verdict, evidence, durationMs });
    console.log(`check ${id} ${verdict} (${durationMs} ms): ${evidence}`);
}

/** Parses a signed dollar string such as "+$1,234.56" into integer cents. */
function parseDollarToCents(text) {
    const cleaned = String(text).replace(/,/g, "").trim();
    const match = /^([+-]?)\$(\d+)\.(\d{2})$/.exec(cleaned);
    if (match === null) {
        return null;
    }
    const sign = match[1] === "-" ? -1 : 1;
    const cents = Number(match[2]) * 100 + Number(match[3]);
    return sign * cents;
}

function activeElementInfo(page) {
    return page.evaluate(() => {
        const el = document.activeElement;
        if (el === null) {
            return "null";
        }
        const cls =
            typeof el.className === "string" && el.className.length > 0
                ? `.${el.className.split(/\s+/).join(".")}`
                : "";
        return `${el.tagName.toLowerCase()}${cls}`;
    });
}

async function main() {
    mkdirSync(screenshotDir, { recursive: true });
    const browser = await chromium.launch({ headless: true });

    try {
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
        });
        const page = await context.newPage();

        page.on("console", (message) => {
            consoleLines.push({ type: message.type(), text: message.text() });
        });
        page.on("pageerror", (error) => {
            pageErrors.push(String(error));
        });

        // ============================================================
        // Check 11: load state resolves within 5 seconds
        // ============================================================
        const loadStart = Date.now();
        lastRecordAt = loadStart;
        let loadOk = true;
        let loadEvidence = "";
        try {
            await page.goto(appUrl, { waitUntil: "domcontentloaded" });
            await page.waitForSelector(".match-card", {
                timeout: LOAD_TIMEOUT_MS,
            });
            const loadMs = Date.now() - loadStart;
            const loadingText = await page
                .getByText("Loading fixture slate...")
                .count();
            loadOk = loadMs <= LOAD_TIMEOUT_MS && loadingText === 0;
            loadEvidence = `match cards visible after ${loadMs} ms, lingering "Loading fixture slate..." nodes: ${loadingText}`;
        } catch (error) {
            loadOk = false;
            loadEvidence = `loading did not resolve within ${LOAD_TIMEOUT_MS} ms: ${String(error).split("\n")[0]}`;
        }
        record(11, loadOk ? "PASS" : "FAIL", loadEvidence);

        if (loadOk === false) {
            printSummary();
            return;
        }

        // ============================================================
        // Check 2: load and structure
        // ============================================================
        const structure = await page.evaluate(() => {
            const count = (sel) => document.querySelectorAll(sel).length;
            const text = (sel) => {
                const el = document.querySelector(sel);
                return el === null ? null : (el.textContent ?? "").trim();
            };
            return {
                matchCards: count(".match-card"),
                positionRows: count(".position-row"),
                scoreChips: count(".score-strip .score-chip"),
                slatePnl: text(".slate-pnl-value"),
                fixtureBadge: (
                    document.querySelector(".disclosure-footer")
                        ?.textContent ?? ""
                ).includes("fixture data"),
                devnetBadge: (
                    document.querySelector(".disclosure-footer")
                        ?.textContent ?? ""
                ).includes("Devnet play money"),
                footerParagraphs: count(".disclosure-footer p"),
                footerText: (document.querySelector(".disclosure-footer")
                    ?.textContent ?? "").slice(0, 60),
            };
        });
        const slatePnlOk =
            structure.slatePnl !== null &&
            /^(\+?\$[\d,]+\.\d{2}|-\$[\d,]+\.\d{2})$/.test(
                structure.slatePnl,
            );
        const structureOk =
            structure.matchCards === 4 &&
            structure.positionRows === 8 &&
            structure.scoreChips === 3 &&
            slatePnlOk &&
            structure.fixtureBadge === true &&
            structure.devnetBadge === true &&
            structure.footerParagraphs === 3;
        record(
            2,
            structureOk ? "PASS" : "FAIL",
            `match cards: ${structure.matchCards}/4, position rows: ${structure.positionRows}/8, score chips: ${structure.scoreChips}/3, slate PnL: "${structure.slatePnl}" (regex ${slatePnlOk ? "match" : "MISS"}), fixture badge: ${structure.fixtureBadge}, devnet badge: ${structure.devnetBadge}, footer paragraphs: ${structure.footerParagraphs}/3, footer start: "${structure.footerText}..."`,
        );

        // ============================================================
        // Check 3: PnL math spot check (rows sum to slate total)
        // ============================================================
        const pnlData = await page.evaluate(() => {
            const rows = Array.from(
                document.querySelectorAll(".position-row"),
            );
            return {
                rowPnlTexts: rows.map(
                    (row) =>
                        row.querySelector(".pos-pnl")?.textContent?.trim() ??
                        "",
                ),
                slate:
                    document.querySelector(".slate-pnl-value")?.textContent?.trim() ??
                    "",
            };
        });
        const rowCents = pnlData.rowPnlTexts.map(parseDollarToCents);
        const sumCents = rowCents.reduce(
            (acc, value) => (value === null ? acc : acc + value),
            0,
        );
        const slateCents = parseDollarToCents(pnlData.slate);
        const allParsed = rowCents.every((value) => value !== null);
        const pnlOk =
            allParsed &&
            slateCents !== null &&
            sumCents === slateCents &&
            slateCents === 772;
        record(
            3,
            pnlOk ? "PASS" : "FAIL",
            `row PnL texts: [${pnlData.rowPnlTexts.join(", ")}] -> cents [${rowCents.join(", ")}], sum: ${sumCents} cents, slate: "${pnlData.slate}" = ${slateCents} cents, expected 772 cents, exact match: ${sumCents === slateCents}`,
        );

        // Screenshot 1: full page desktop cockpit.
        const desktopShot = join(screenshotDir, "01-desktop-fullpage.png");
        await page.screenshot({ path: desktopShot, fullPage: true });
        console.log(`wrote ${desktopShot}`);

        // ============================================================
        // Check 4 and 5: drawer interactions and focus behavior
        // ============================================================
        const firstRow = page.locator(".position-row").first();
        const drawer = page.locator(".drawer");
        const interactionNotes = [];
        let focusOnOpen = "";
        let focusAfterEscape = "";
        let interactionsOk = true;

        try {
            // Open, confirm close button focus (check 5a), screenshot 2, Escape.
            await firstRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            focusOnOpen = await activeElementInfo(page);
            if (focusOnOpen.includes("drawer-close") === false) {
                interactionsOk = false;
                interactionNotes.push(
                    `focus after open was "${focusOnOpen}", expected drawer-close`,
                );
            } else {
                interactionNotes.push(
                    `focus after open: ${focusOnOpen}`,
                );
            }
            const drawerShot = join(screenshotDir, "02-drawer-open.png");
            await page.screenshot({ path: drawerShot });
            console.log(`wrote ${drawerShot}`);

            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
            interactionNotes.push("Escape closed the drawer");

            // Backdrop click at coordinates outside the drawer.
            await firstRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            const pointInfo = await page.evaluate(() => {
                const el = document.elementFromPoint(100, 400);
                return el === null
                    ? "null"
                    : `${el.tagName.toLowerCase()}.${String(el.className)}`;
            });
            await page.mouse.click(100, 400);
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
            interactionNotes.push(
                `backdrop click at (100, 400) hit ${pointInfo} and closed the drawer`,
            );

            // Click inside the drawer body must not close it.
            await firstRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            await page.locator(".criteria-quote").click();
            await page.waitForTimeout(400);
            const stillOpenAfterInnerClick = await drawer.isVisible();
            if (stillOpenAfterInnerClick === false) {
                interactionsOk = false;
                interactionNotes.push(
                    "click inside the drawer (criteria text) CLOSED the drawer, expected it to stay open",
                );
            } else {
                interactionNotes.push(
                    "click on criteria text kept the drawer open",
                );
            }

            // Close button closes.
            await page.locator(".drawer-close").click();
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
            interactionNotes.push("close button closed the drawer");

            // Reopen and Escape to observe focus after close (report only).
            await firstRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
            focusAfterEscape = await activeElementInfo(page);
            interactionNotes.push(
                `focus after Escape close: ${focusAfterEscape} (reported only)`,
            );
        } catch (error) {
            interactionsOk = false;
            interactionNotes.push(
                `interaction flow error: ${String(error).split("\n")[0]}`,
            );
            await page.keyboard.press("Escape").catch(() => undefined);
        }

        record(
            4,
            interactionsOk ? "PASS" : "FAIL",
            interactionNotes.join("; "),
        );
        record(
            5,
            focusOnOpen.includes("drawer-close")
                ? "PASS"
                : "FAIL",
            `on open: activeElement = ${focusOnOpen} (expected drawer-close); after Escape: activeElement = ${focusAfterEscape} (reported only, not asserted)`,
        );

        // ============================================================
        // Check 6: verify flow against real devnet
        // ============================================================
        let verifyOk = false;
        let verifyEvidence = "";
        try {
            await firstRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            const verifySection = page
                .locator("section.drawer-section")
                .filter({ hasText: "On-chain record" });
            await verifySection.waitFor({ state: "visible", timeout: 5000 });
            await verifySection.scrollIntoViewIfNeeded();
            const verifyButton = verifySection.getByRole("button", {
                name: "Verify record",
            });
            await verifyButton.click({ timeout: 5000 });

            let ledgerTimedOut = false;
            try {
                await page.waitForFunction(
                    () => {
                        const live = document.querySelector(
                            ".drawer-section [aria-live]",
                        );
                        if (live === null) {
                            return false;
                        }
                        return /PASS|FAIL/.test(live.textContent ?? "");
                    },
                    undefined,
                    { timeout: VERIFY_LEDGER_TIMEOUT_MS },
                );
            } catch {
                ledgerTimedOut = true;
            }

            const verifyState = await page.evaluate(() => {
                const live = document.querySelector(
                    ".drawer-section [aria-live]",
                );
                const lines =
                    live === null
                        ? []
                        : Array.from(live.querySelectorAll("p")).map(
                              (p) => (p.textContent ?? "").trim(),
                          );
                const link = live?.querySelector("a") ?? null;
                const rect = link?.getBoundingClientRect() ?? null;
                return {
                    lines,
                    text: live?.textContent ?? "",
                    linkHref: link?.getAttribute("href") ?? null,
                    linkVisible:
                        rect !== null && rect.width > 0 && rect.height > 0,
                };
            });
            const passLines = verifyState.lines.filter((line) =>
                line.startsWith("PASS "),
            );
            const failLines = verifyState.lines.filter((line) =>
                line.startsWith("FAIL "),
            );
            const overallVerified = /Verified/.test(
                verifyState.text.replace("Verification failed", ""),
            );
            const hrefOk =
                verifyState.linkHref !== null &&
                verifyState.linkHref.includes("explorer.solana.com/tx/") &&
                verifyState.linkHref.includes("cluster=devnet") &&
                verifyState.linkHref.length > 0;
            verifyOk =
                ledgerTimedOut === false &&
                passLines.length >= 4 &&
                failLines.length === 0 &&
                overallVerified &&
                hrefOk &&
                verifyState.linkVisible;
            verifyEvidence = ledgerTimedOut
                ? `ledger never showed PASS/FAIL within ${VERIFY_LEDGER_TIMEOUT_MS} ms, ledger content: "${verifyState.text}" (lines: ${JSON.stringify(verifyState.lines)})`
                : `PASS lines: ${passLines.length} (>=4 required), FAIL lines: ${failLines.length}, overall "Verified": ${overallVerified}, explorer href: "${verifyState.linkHref}", link visible: ${verifyState.linkVisible}, ledger: ${JSON.stringify(verifyState.lines)}`;
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
        } catch (error) {
            const leftover = await page
                .evaluate(() => {
                    const live = document.querySelector(
                        ".drawer-section [aria-live]",
                    );
                    return live?.textContent ?? "(no ledger found)";
                })
                .catch(() => "(could not read ledger)");
            verifyEvidence = `verify flow error: ${String(error).split("\n")[0]}; ledger captured: "${leftover}"`;
            await page.keyboard.press("Escape").catch(() => undefined);
        }
        record(6, verifyOk ? "PASS" : "FAIL", verifyEvidence);

        // ============================================================
        // Check 7: cross match drawer (second match card, first row)
        // ============================================================
        try {
            const secondCardRow = page
                .locator(".match-card")
                .nth(1)
                .locator(".position-row")
                .first();
            await secondCardRow.click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            const crossState = await page.evaluate(() => {
                const drawerEl = document.querySelector(".drawer");
                const chip = drawerEl?.querySelector(
                    ".pos-sub .authority-chip",
                );
                const sections = Array.from(
                    drawerEl?.querySelectorAll("section.drawer-section") ?? [],
                );
                const recordSection = sections.find((s) =>
                    (s.textContent ?? "").includes("On-chain record"),
                );
                const verifyBtn =
                    recordSection === undefined
                        ? null
                        : recordSection.querySelector("button");
                return {
                    marketChip: (chip?.textContent ?? "").trim(),
                    drawerText: (drawerEl?.textContent ?? "").slice(0, 200),
                    hasRecordSection: recordSection !== undefined,
                    verifyButton:
                        verifyBtn === null
                            ? null
                            : {
                                  text: (verifyBtn.textContent ?? "").trim(),
                                  disabled: verifyBtn.disabled === true,
                              },
                    sectionTitles: sections.map(
                        (s) =>
                            (s.querySelector("h3")?.textContent ?? "").trim(),
                    ),
                };
            });
            const showsMarket =
                crossState.marketChip === "mkt-liv-bri-1";
            const crossOk =
                showsMarket &&
                (crossState.hasRecordSection === false ||
                    crossState.verifyButton === null ||
                    crossState.verifyButton.disabled === true);
            record(
                7,
                crossOk ? "PASS" : "FAIL",
                `market chip: "${crossState.marketChip}" (expected mkt-liv-bri-1), "On-chain record" section present: ${crossState.hasRecordSection}, verify button: ${
                    crossState.verifyButton === null
                        ? "none"
                        : `"${crossState.verifyButton.text}" disabled=${crossState.verifyButton.disabled}`
                }, section titles: [${crossState.sectionTitles.join(" | ")}]`,
            );
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden", timeout: 5000 });
        } catch (error) {
            record(
                7,
                "FAIL",
                `cross match drawer error: ${String(error).split("\n")[0]}`,
            );
            await page.keyboard.press("Escape").catch(() => undefined);
        }

        // ============================================================
        // Check 8: paste wallet fallback
        // ============================================================
        try {
            const pasteInput = page.locator(
                'input[aria-label="Paste wallet address"]',
            );
            await pasteInput.waitFor({ state: "visible", timeout: 5000 });
            await pasteInput.fill(
                "7kQm2xWvB5nHd9RjTfYc3LpSa8EgUz4VrN6iXw",
            );
            await page
                .locator('button[aria-label="Use pasted wallet address"]')
                .click();
            const chip = page.locator(".badges .authority-chip");
            await chip.waitFor({ state: "visible", timeout: 5000 });
            const chipText = (await chip.textContent())?.trim() ?? "";
            const chipOk = /^.{4}\.\.\..{4}$/.test(chipText);
            const inputStillThere = await pasteInput.isVisible();

            await page.getByRole("button", { name: "Clear" }).click();
            await page.waitForTimeout(300);
            const inputBack = await pasteInput.isVisible();
            const chipGone = (await chip.count()) === 0;
            const pasteOk = chipOk && inputBack && chipGone;
            record(
                8,
                pasteOk ? "PASS" : "FAIL",
                `chip text after Use: "${chipText}" (4+...+4 pattern: ${chipOk}), input still visible while chip shown: ${inputStillThere}, after Clear: input visible: ${inputBack}, chip removed: ${chipGone}`,
            );
        } catch (error) {
            record(
                8,
                "FAIL",
                `paste wallet flow error: ${String(error).split("\n")[0]}`,
            );
            await page.keyboard.press("Escape").catch(() => undefined);
        }

        // ============================================================
        // Check 9: responsive at 390x844
        // ============================================================
        try {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.reload({ waitUntil: "domcontentloaded" });
            await page.waitForSelector(".match-card", {
                timeout: LOAD_TIMEOUT_MS,
            });

            const mobileShot = join(screenshotDir, "03-mobile-viewport.png");
            await page.screenshot({ path: mobileShot, fullPage: true });
            console.log(`wrote ${mobileShot}`);

            const mobileState = await page.evaluate(() => {
                const doc = document.documentElement;
                const overflow = [];
                // An element past the viewport only scrolls the page when no
                // ancestor clips or scrolls it horizontally.
                const insideScroller = (el) => {
                    let node = el.parentElement;
                    while (node !== null) {
                        const ox = getComputedStyle(node).overflowX;
                        if (ox === "auto" || ox === "scroll" || ox === "hidden") {
                            return true;
                        }
                        node = node.parentElement;
                    }
                    return false;
                };
                for (const el of Array.from(document.querySelectorAll("*"))) {
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 0 && rect.right > window.innerWidth + 1) {
                        const cls =
                            typeof el.className === "string"
                                ? `.${el.className.split(/\s+/).filter(Boolean).join(".")}`
                                : "";
                        overflow.push(
                            `${el.tagName.toLowerCase()}${cls} right=${Math.round(rect.right)}${insideScroller(el) ? " (inside h-scroll, contained)" : " (contributes to page scroll)"}`,
                        );
                    }
                }
                const fixtureVisible = (() => {
                    const el = document.querySelector(".disclosure-footer");
                    if (el === null) return false;
                    const r = el.getBoundingClientRect();
                    return (
                        r.width > 0 &&
                        r.height > 0 &&
                        (el.textContent ?? "").includes("fixture data")
                    );
                })();
                const devnetVisible = (() => {
                    const el = document.querySelector(".disclosure-footer");
                    if (el === null) return false;
                    const r = el.getBoundingClientRect();
                    return (
                        r.width > 0 &&
                        r.height > 0 &&
                        (el.textContent ?? "").includes("Devnet play money")
                    );
                })();
                const cardCount = document.querySelectorAll(
                    ".match-card",
                ).length;
                const firstCardRect = document
                    .querySelector(".match-card")
                    ?.getBoundingClientRect();
                return {
                    scrollWidth: doc.scrollWidth,
                    innerWidth: window.innerWidth,
                    overflow: overflow.slice(0, 10),
                    fixtureVisible,
                    devnetVisible,
                    cardCount,
                    firstCardVisible:
                        firstCardRect !== undefined &&
                        firstCardRect.width > 0 &&
                        firstCardRect.right <= window.innerWidth + 1,
                };
            });

            const noHScroll =
                mobileState.scrollWidth <= mobileState.innerWidth + 1;
            const uncontained = mobileState.overflow.filter((entry) =>
                entry.includes("contributes to page scroll"),
            );
            const badgesOk =
                mobileState.fixtureVisible && mobileState.devnetVisible;
            const cardsOk =
                mobileState.cardCount === 4 && mobileState.firstCardVisible;

            await page.locator(".position-row").first().click();
            await drawer.waitFor({ state: "visible", timeout: 5000 });
            const drawerBox = await drawer.boundingBox();
            const drawerFits =
                drawerBox !== null && drawerBox.width <= 390;
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden", timeout: 5000 });

            const mobileOk =
                noHScroll &&
                badgesOk &&
                cardsOk &&
                drawerFits &&
                uncontained.length === 0;
            record(
                9,
                mobileOk ? "PASS" : "FAIL",
                `scrollWidth ${mobileState.scrollWidth} vs innerWidth ${mobileState.innerWidth} (no h-scroll: ${noHScroll}), overflowing elements: [${mobileState.overflow.join("; ") || "none"}], uncontained (page scrolling) count: ${uncontained.length}, fixture badge visible: ${mobileState.fixtureVisible}, devnet badge visible: ${mobileState.devnetVisible}, match cards: ${mobileState.cardCount} (first in viewport: ${mobileState.firstCardVisible}), drawer width: ${drawerBox === null ? "null" : `${drawerBox.width}px`} (fits 390: ${drawerFits})`,
            );
        } catch (error) {
            record(
                9,
                "FAIL",
                `responsive flow error: ${String(error).split("\n")[0]}`,
            );
            await page.keyboard.press("Escape").catch(() => undefined);
        }

        // ============================================================
        // Check 10: reduced motion disables the live pill pulse
        // ============================================================
        try {
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.emulateMedia({ reducedMotion: "reduce" });
            await page.reload({ waitUntil: "domcontentloaded" });
            await page.waitForSelector(".match-card", {
                timeout: LOAD_TIMEOUT_MS,
            });
            const motion = await page.evaluate(() => {
                const pill = document.querySelector(".live-pill");
                if (pill === null) {
                    return null;
                }
                const style = getComputedStyle(pill, "::before");
                return {
                    animationName: style.animationName,
                    animation: style.animation,
                };
            });
            const motionOk =
                motion !== null && motion.animationName === "none";
            record(
                10,
                motionOk ? "PASS" : "FAIL",
                motion === null
                    ? "no .live-pill element found on the page"
                    : `live-pill::before animationName: "${motion.animationName}", animation shorthand: "${motion.animation}" (expected "none")`,
            );
        } catch (error) {
            record(
                10,
                "FAIL",
                `reduced motion flow error: ${String(error).split("\n")[0]}`,
            );
        }

        // ============================================================
        // Check 1: console cleanliness (evaluated last, whole run)
        // ============================================================
        const consoleErrors = consoleLines.filter(
            (line) => line.type === "error",
        );
        const consoleWarnings = consoleLines.filter(
            (line) => line.type === "warning" || line.type === "warn",
        );
        const cleanOk = pageErrors.length === 0 && consoleErrors.length === 0;
        record(
            1,
            cleanOk ? "PASS" : "FAIL",
            `pageerrors: ${pageErrors.length}${pageErrors.length > 0 ? ` [${pageErrors.join(" | ")}]` : ""}, console.error: ${consoleErrors.length}${consoleErrors.length > 0 ? ` [${consoleErrors.map((line) => line.text).join(" | ")}]` : ""}, console warnings: ${consoleWarnings.length}${consoleWarnings.length > 0 ? ` [${consoleWarnings.map((line) => line.text).join(" | ")}]` : ""}`,
        );

        printSummary();
    } finally {
        await browser.close();
    }
}

function printSummary() {
    const typeCounts = new Map();
    for (const line of consoleLines) {
        typeCounts.set(line.type, (typeCounts.get(line.type) ?? 0) + 1);
    }
    console.log("\n=== CONSOLE SUMMARY ===");
    console.log(
        `messages by type: ${Array.from(typeCounts.entries()).map(([type, count]) => `${type}=${count}`).join(", ") || "none"}`,
    );
    for (const line of consoleLines) {
        console.log(`  [${line.type}] ${line.text}`);
    }
    for (const error of pageErrors) {
        console.log(`  [pageerror] ${error}`);
    }

    console.log("\n=== NUMBERED RESULTS ===");
    for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
        const entry = results.get(id);
        if (entry === undefined) {
            console.log(`${id}. NOT RUN`);
            continue;
        }
        console.log(
            `${id}. ${entry.verdict} (${entry.durationMs} ms): ${entry.evidence}`,
        );
    }
    const fails = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(
        (id) => results.get(id)?.verdict === "FAIL",
    );
    console.log(
        `\nTOTAL: ${results.size} checks, failures: ${fails.length}${fails.length > 0 ? ` (checks ${fails.join(", ")})` : ""}`,
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
