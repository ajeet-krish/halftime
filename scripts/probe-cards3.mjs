// Probe 3: compare fullPage capture techniques against the animation-layer gap.
import { chromium } from "playwright";

const browser = await chromium.launch();

// Technique A: reduced motion (kills .match-card animation entirely) + fullPage.
{
    const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
    });
    await page.goto("http://localhost:5173/?static=1", { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: "screenshots/probe-a-reduced-fullpage.png", fullPage: true });
    await page.close();
    console.log("A done (reducedMotion + fullPage)");
}

// Technique B: tall viewport, plain screenshot (everything inside the viewport).
{
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto("http://localhost:5173/?static=1", { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 1440, height: Math.min(height + 40, 16000) });
    await page.waitForTimeout(500);
    await page.screenshot({ path: "screenshots/probe-b-tall-viewport.png" });
    await page.close();
    console.log("B done (tall viewport), page height:", height);
}

await browser.close();
