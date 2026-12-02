import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const halftimeDir = join(scriptDir, "..");
const screenshotDir = join(halftimeDir, "screenshots");
const appUrl = "http://localhost:5173/?static=1";

const VERIFY_RESULT_TIMEOUT_MS = 8000;

/** Waits until the verify card's aria-live ledger shows a PASS or FAIL line. */
function waitForVerifyLedger(page) {
    return page.waitForFunction(
        () => {
            const live = document.querySelector(".drawer-section [aria-live]");
            if (live === null) {
                return false;
            }
            return /PASS|FAIL/.test(live.textContent ?? "");
        },
        undefined,
        { timeout: VERIFY_RESULT_TIMEOUT_MS },
    );
}

async function main() {
    mkdirSync(screenshotDir, { recursive: true });
    const written = [];
    const browser = await chromium.launch({ headless: true });

    try {
        const context = await browser.newContext({
            viewport: { width: 1440, height: 900 },
            deviceScaleFactor: 2,
        });
        const page = await context.newPage();

        await page.goto(appUrl, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".match-card", { timeout: 30000 });
        await page.waitForSelector(".disclosure-footer", { timeout: 30000 });

        const record = (name, filePath) => {
            const size = statSync(filePath).size;
            written.push({ name, size });
            console.log(`wrote ${name} (${size} bytes)`);
        };

        const shot = async (name, produce) => {
            const filePath = join(screenshotDir, name);
            await produce(filePath);
            record(name, filePath);
        };

        await shot("01-cockpit-overview.png", (path) =>
            page.screenshot({ path, fullPage: true }),
        );

        const firstCard = page.locator(".match-card").first();
        await shot("02-match-card.png", (path) => firstCard.screenshot({ path }));

        const firstRow = page.locator(".position-row").first();
        const drawer = page.locator(".drawer");

        await firstRow.click();
        await drawer.waitFor({ state: "visible" });
        await shot("03-position-drawer.png", (path) => drawer.screenshot({ path }));
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });

        await firstRow.click();
        await drawer.waitFor({ state: "visible" });
        const verifySection = page
            .locator("section.drawer-section")
            .filter({ hasText: "On-chain record" });
        await verifySection.waitFor({ state: "visible" });
        await verifySection.scrollIntoViewIfNeeded();

        const verifyButton = verifySection.getByRole("button", {
            name: "Verify record",
        });
        const runVerifyOnce = async () => {
            if ((await verifyButton.count()) === 0) {
                return;
            }
            await verifyButton.click({ timeout: 5000 });
        };

        await runVerifyOnce();
        try {
            await waitForVerifyLedger(page);
        } catch {
            await verifyButton
                .waitFor({ state: "visible", timeout: 2000 })
                .catch(() => undefined);
            if ((await verifyButton.isEnabled().catch(() => false)) === true) {
                await runVerifyOnce();
            }
            await waitForVerifyLedger(page).catch(() => {
                console.log(
                    "verify ledger did not show PASS or FAIL within the window; capturing current state",
                );
            });
        }
        await verifySection.scrollIntoViewIfNeeded();
        await shot("04-verify-card.png", (path) => verifySection.screenshot({ path }));

        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });

        const badges = page.locator(".badges");
        await shot("05-wallet-chip.png", (path) => badges.screenshot({ path }));

        const footer = page.locator(".disclosure-footer");
        await shot("06-disclosure-footer.png", (path) => footer.screenshot({ path }));

        const topbar = page.locator(".topbar");
        await shot("07-fixture-badge.png", (path) => topbar.screenshot({ path }));

        console.log(`\n${written.length} screenshots written to ${screenshotDir}:`);
        for (const { name, size } of written) {
            console.log(`  ${name}  ${size} bytes`);
        }
    } finally {
        await browser.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
