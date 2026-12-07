import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const screenshotDir = join(scriptDir, "..", "screenshots");
const baseUrl = "https://halftimesports.vercel.app";
const ESPN_HOST = "site.api.espn.com";

/**
 * Chromium in this environment cannot reach site.api.espn.com (connection
 * fails or comes back without CORS headers), while Node fetch and curl get
 * 200 with access-control-allow-origin: *. Real user browsers do load the
 * board (see live-match-market.png), so fulfill ESPN requests from Node to
 * capture the deployed UI with real scoreboard data.
 */
async function installEspnFallback(context) {
    await context.route(
        (url) => url.hostname === ESPN_HOST,
        async (route) => {
            const target = route.request().url();
            try {
                const upstream = await fetch(target, {
                    headers: { Accept: "application/json" },
                });
                const body = Buffer.from(await upstream.arrayBuffer());
                await route.fulfill({
                    status: upstream.status,
                    headers: {
                        "content-type":
                            upstream.headers.get("content-type") ??
                            "application/json",
                        "access-control-allow-origin": "*",
                    },
                    body,
                });
            } catch {
                await route.abort();
            }
        },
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
        await installEspnFallback(context);
        const page = await context.newPage();

        const shot = async (name) => {
            const filePath = join(screenshotDir, name);
            await page.screenshot({ path: filePath, fullPage: true });
            const size = statSync(filePath).size;
            written.push({ name, size });
            console.log(`wrote ${name} (${size} bytes)`);
        };

        // Demo Slate: freeze the deterministic replay with ?static=1.
        await page.goto(`${baseUrl}/?static=1`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".match-card", { timeout: 30000 });
        await page.waitForSelector(".disclosure-footer", { timeout: 30000 });
        await page.waitForTimeout(1500);
        await shot("demo-slate-fullpage.png");

        // Live Board: reload WITHOUT ?static=1 so polling and the ESPN
        // scoreboard fetch are enabled (static mode freezes replay and
        // disables the live poll that loads the board).
        await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".match-card", { timeout: 30000 });
        await page.getByRole("button", { name: "Live Board" }).click();

        // Score chips only render once ESPN fixtures have loaded.
        await page.waitForSelector(".score-chip", { timeout: 45000 });
        await page.waitForTimeout(2500);
        await shot("live-board-fullpage.png");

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
