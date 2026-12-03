// Probe 2: element shots of cards 2/3 + fullPage with animations disabled.
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:5173/?static=1", { waitUntil: "networkidle" });
await page.waitForTimeout(2000);

const cards = await page.$$(".match-card");
console.log("cards found:", cards.length);

// Element screenshots scroll the card into view first.
await cards[1].screenshot({ path: "screenshots/probe-card2-element.png" });
await cards[2].screenshot({ path: "screenshots/probe-card3-element.png" });

// Full page, animations fast-forwarded to completion by Playwright.
await page.screenshot({
    path: "screenshots/probe-fullpage-anim-disabled.png",
    fullPage: true,
    animations: "disabled",
});

// Viewport-only shot after scrolling to card 2 (no beyond-viewport capture).
await cards[1].scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
await page.screenshot({ path: "screenshots/probe-viewport-scrolled.png" });

await browser.close();
console.log("done");
