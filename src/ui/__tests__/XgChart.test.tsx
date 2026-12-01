/**
 * XgChart render tests. The project has no DOM test environment (no
 * jsdom, no testing library), so the component is rendered to an HTML
 * string with react-dom/server and asserted on markup. This keeps the
 * test environment dependency free while still exercising the real
 * component output.
 */
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import XgChart from "../XgChart";
import { formatScaledXg } from "../../data/statsSource";
import type { XgEvent, XgPoint } from "../../data/statsSource";

const HOME_LABEL = "Arsenal";
const AWAY_LABEL = "Chelsea";
const SOURCE_LABEL = "modeled xG, fixture data";

const seriesA: XgPoint[] = [
    { minute: 0, valueScaled: "0" },
    { minute: 23, valueScaled: "6400" },
    { minute: 67, valueScaled: "19200" },
];
const seriesB: XgPoint[] = [
    { minute: 0, valueScaled: "0" },
    { minute: 51, valueScaled: "7300" },
];
const events: XgEvent[] = [
    { minute: 23, minuteLabel: "23'", team: "A", kind: "GOAL", label: "Saka" },
    { minute: 45, minuteLabel: "45'", team: "A", kind: "PERIOD", label: "Half time" },
];

describe("XgChart render", () => {
    test("team key shows both teams with formatted finals, caption shows sourceLabel", () => {
        const markup = renderToStaticMarkup(
            <XgChart
                seriesA={seriesA}
                seriesB={seriesB}
                events={events}
                homeLabel={HOME_LABEL}
                awayLabel={AWAY_LABEL}
                sourceLabel={SOURCE_LABEL}
            />
        );
        expect(markup).toContain(`${HOME_LABEL} ${formatScaledXg("19200")}`);
        expect(markup).toContain(`${AWAY_LABEL} ${formatScaledXg("7300")}`);
        expect(markup).toContain(
            `<p class="xg-caption">${SOURCE_LABEL}</p>`
        );
        expect(markup).toContain("Saka");
        expect(markup).toContain("Half time");
    });

    test("svg carries role img with an aria label naming both teams", () => {
        const markup = renderToStaticMarkup(
            <XgChart
                seriesA={seriesA}
                seriesB={seriesB}
                events={events}
                homeLabel={HOME_LABEL}
                awayLabel={AWAY_LABEL}
                sourceLabel={SOURCE_LABEL}
            />
        );
        const svgTag = markup.match(/<svg[^>]*>/)?.[0] ?? "";
        expect(svgTag.length).toBeGreaterThan(0);
        expect(svgTag).toContain('role="img"');
        expect(svgTag).toContain(HOME_LABEL);
        expect(svgTag).toContain(AWAY_LABEL);
    });

    test("empty series render the fallback text and no svg", () => {
        const markup = renderToStaticMarkup(
            <XgChart
                seriesA={[]}
                seriesB={[]}
                events={[]}
                homeLabel={HOME_LABEL}
                awayLabel={AWAY_LABEL}
                sourceLabel={SOURCE_LABEL}
            />
        );
        expect(markup).toContain("No xG data for this match.");
        expect(markup).not.toContain("<svg");
    });
});
