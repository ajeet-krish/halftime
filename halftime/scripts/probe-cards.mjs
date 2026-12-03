// One-off probe: are match cards painted after the entrance animation settles?
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:5173/?static=1", { waitUntil: "networkidle" });

async function report(label) {
    const info = await page.$$eval(".match-card", (cards) =>
        cards.map((card) => {
            const cs = getComputedStyle(card);
            return {
                opacity: cs.opacity,
                animName: cs.animationName,
                animDelay: cs.animationDelay,
                animState: cs.animationPlayState,
                fillMode: cs.animationFillMode,
                running: card.getAnimations().map((a) => ({
                    name: a.animationName ?? a.effect?.getKeyframes?.().length,
                    playState: a.playState,
                    currentTime: a.currentTime,
                })),
            };
        }),
    );
    console.log(label, JSON.stringify(info, null, 2));
}

await page.waitForTimeout(2000);
await report("AFTER 2s:");
await page.screenshot({ path: "screenshots/probe-after2s.png", fullPage: true });
await browser.close();
