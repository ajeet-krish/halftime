/**
 * MatchEvents render tests. Same pattern as XgChart.test.tsx: the project
 * has no DOM test environment (no jsdom, no testing library), so the
 * component is rendered to an HTML string with react-dom/server and the
 * markup is asserted directly. This keeps the environment dependency
 * free while still exercising the real component output.
 */
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { MatchEvents } from "../MatchEvents";
import type { XgEvent } from "../../data/statsSource";

const HOME_LABEL = "Arsenal";
const AWAY_LABEL = "Chelsea";

/** Synthetic timeline: a shot at 10, a goal at 20, half time at 45. */
const synthetic: XgEvent[] = [
    { minute: 10, minuteLabel: "10'", team: "A", kind: "SHOT", label: "Saka effort" },
    { minute: 20, minuteLabel: "20'", team: "B", kind: "GOAL", label: "Palmer" },
    { minute: 45, minuteLabel: "45'", team: "A", kind: "PERIOD", label: "Half time" },
];

/** Card style events for the kind label assertions. */
const cardEvents: XgEvent[] = [
    { minute: 17, minuteLabel: "17'", team: "B", kind: "YELLOW", label: "Caicedo booked" },
    { minute: 38, minuteLabel: "38'", team: "A", kind: "SAVE", label: "Raya saves" },
];

function render(events: XgEvent[], clockMinute: number | null): string {
    return renderToStaticMarkup(
        <MatchEvents
            events={events}
            homeLabel={HOME_LABEL}
            awayLabel={AWAY_LABEL}
            clockMinute={clockMinute}
        />
    );
}

/** Count of rendered row elements in the markup string. */
function rowCount(markup: string): number {
    return (markup.match(/event-row/g) ?? []).length;
}

describe("MatchEvents render", () => {
    test("null clockMinute renders every event as a row", () => {
        const markup = render(synthetic, null);
        expect(markup).toContain('<section class="events-block"');
        expect(markup).toContain('<ol class="events-list">');
        expect(rowCount(markup)).toBe(synthetic.length);
        expect(markup).toContain("Saka effort");
        expect(markup).toContain("Palmer");
        expect(markup).toContain("Half time");
    });

    test("clockMinute 15 keeps only the 10th minute shot row", () => {
        const markup = render(synthetic, 15);
        expect(rowCount(markup)).toBe(1);
        expect(markup).toContain("Shot");
        // renderToStaticMarkup escapes the apostrophe in minute labels.
        expect(markup).toContain("10&#x27;");
        expect(markup).not.toContain("Goal");
        expect(markup).not.toContain("Period");
        expect(markup).not.toContain("Palmer");
        expect(markup).not.toContain("20&#x27;");
        expect(markup).not.toContain("45&#x27;");
    });

    test("clock below every event minute renders an empty output", () => {
        const markup = render(synthetic, 5);
        expect(markup).toBe("");
    });

    test("PERIOD row carries event-period, goal chip carries event-kind goal, team A shows the home abbreviation", () => {
        const markup = render(synthetic, null);
        expect(markup).toContain('class="event-row event-period"');
        expect(markup).toContain('class="event-kind goal"');
        expect(markup).toContain(`<span class="event-team home">${HOME_LABEL.slice(0, 3).toUpperCase()}</span>`);
        expect(markup).toContain('<span class="event-team away">CHE</span>');
        expect(markup).toContain("Half time");
    });

    test("YELLOW renders the label Yellow and SAVE renders the label Save", () => {
        const markup = render(cardEvents, null);
        expect(markup).toContain('class="event-kind yellow"');
        expect(markup).toContain(">Yellow<");
        expect(markup).toContain('class="event-kind save"');
        expect(markup).toContain(">Save<");
        expect(markup).toContain("Caicedo booked");
        expect(markup).toContain("Raya saves");
    });
});
