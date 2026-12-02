/**
 * Fixture stats coverage for the Match Story deep dive: load
 * validation, defensive copy semantics, cumulative xG series invariants,
 * and cross checks between the stats fixture and the slate fixture
 * (scoreline goal counts, possession sums).
 */
import { describe, expect, test } from "vitest";

import rawStats from "../../../fixtures/stats-soccer-3matches.json";
import slate from "../../../fixtures/slate-soccer-3matches.json";
import { loadDefaultFixtureStats } from "../fixtureStatsClient";
import type { FixtureStatsClient } from "../fixtureStatsClient";
import { formatScaledXg } from "../statsSource";
import { REPLAY_TICK_COUNT, replayStateAt } from "../../domain/replay";

const SLATE_IDS: readonly string[] = ["match-ars-che", "match-liv-bri", "match-mci-new"];
const EXPECTED_SOURCE_LABEL = "modeled xG, fixture data";

/** Total goals from the slate fixture scoreline for a match id. */
function slateGoals(matchId: string): number {
    const match = slate.matches.find((row) => row.id === matchId);
    if (match === undefined) {
        throw new Error(`slate fixture has no match ${matchId}`);
    }
    return match.score.a + match.score.b;
}

async function freshClient(): Promise<FixtureStatsClient> {
    return await loadDefaultFixtureStats();
}

describe("loadDefaultFixtureStats", () => {
    test("resolves with a non empty label and fixture mode", async () => {
        const client = await freshClient();
        expect(client.mode).toBe("fixture");
        expect(client.getLabel().trim().length).toBeGreaterThan(0);
    });

    test("fixture carries exactly three stats entries with the slate match ids", async () => {
        expect(rawStats.stats).toHaveLength(3);
        expect(rawStats.stats.map((entry) => entry.matchId)).toEqual([...SLATE_IDS]);
        const client = await freshClient();
        for (const id of SLATE_IDS) {
            const stats = await client.getMatchStats(id);
            expect(stats, `stats missing for ${id}`).not.toBeNull();
            expect(stats?.matchId).toBe(id);
        }
    });
});

describe("getMatchStats", () => {
    test("returns a copy: mutating one result does not affect a second call", async () => {
        const client = await freshClient();
        const first = await client.getMatchStats("match-ars-che");
        expect(first).not.toBeNull();
        if (first === null) {
            return;
        }
        first.home.shots = 999;
        first.home.xgScaled = "0";
        first.xgSeries.A.push({ minute: 999, valueScaled: "99999" });
        first.xgSeries.A[1].valueScaled = "77777";
        const originalEventCount = first.events.length;
        first.events.length = 0;

        const second = await client.getMatchStats("match-ars-che");
        expect(second).not.toBeNull();
        if (second === null) {
            return;
        }
        expect(second.home.shots).toBe(12);
        expect(second.home.xgScaled).toBe("19200");
        expect(second.xgSeries.A).toHaveLength(8);
        expect(second.xgSeries.A[1].valueScaled).toBe("800");
        expect(second.events).toHaveLength(originalEventCount);
        expect(second.events.length).toBeGreaterThan(0);
    });

    test("unknown match id returns null", async () => {
        const client = await freshClient();
        expect(await client.getMatchStats("match-nope-xxx")).toBeNull();
        expect(await client.getMatchStats("")).toBeNull();
    });
});

describe("series invariants per entry", () => {
    test.each(SLATE_IDS)("%s: series A and B start at minute 0 with value 0", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        expect(stats.xgSeries.A[0]).toEqual({ minute: 0, valueScaled: "0" });
        expect(stats.xgSeries.B[0]).toEqual({ minute: 0, valueScaled: "0" });
    });

    test.each(SLATE_IDS)("%s: series values are monotone non decreasing by BigInt compare", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        for (const key of ["A", "B"] as const) {
            const series = stats.xgSeries[key];
            for (let i = 1; i < series.length; i++) {
                const prev = BigInt(series[i - 1].valueScaled);
                const curr = BigInt(series[i].valueScaled);
                expect(curr >= prev, `${id} series ${key} dropped at index ${i}`).toBe(true);
            }
        }
    });

    test.each(SLATE_IDS)("%s: last series value equals the team xgScaled total", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        const lastA = stats.xgSeries.A[stats.xgSeries.A.length - 1];
        const lastB = stats.xgSeries.B[stats.xgSeries.B.length - 1];
        expect(lastA.valueScaled).toBe(stats.home.xgScaled);
        expect(lastB.valueScaled).toBe(stats.away.xgScaled);
    });

    test.each(SLATE_IDS)("%s: every series minute is an integer >= 0 and non decreasing", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        for (const key of ["A", "B"] as const) {
            const series = stats.xgSeries[key];
            for (let i = 0; i < series.length; i++) {
                const minute = series[i].minute;
                expect(Number.isInteger(minute), `${id} series ${key} index ${i} minute`).toBe(true);
                expect(minute >= 0, `${id} series ${key} index ${i} minute`).toBe(true);
                if (i > 0) {
                    expect(minute >= series[i - 1].minute, `${id} series ${key} minute order`).toBe(true);
                }
            }
        }
    });
});

describe("cross checks per entry", () => {
    test.each(SLATE_IDS)("%s: possession home plus away equals 10000 scaled", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        const sum = BigInt(stats.home.possessionScaled) + BigInt(stats.away.possessionScaled);
        expect(sum).toBe(10000n);
    });

    test.each(SLATE_IDS)("%s: shots on target never exceed shots", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        expect(stats.home.shotsOnTarget).toBeLessThanOrEqual(stats.home.shots);
        expect(stats.away.shotsOnTarget).toBeLessThanOrEqual(stats.away.shots);
    });

    test.each(SLATE_IDS)("%s: GOAL event count matches the final replay scoreline", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        const goals = stats.events.filter((event) => event.kind === "GOAL").length;
        // The replay can change the score (e.g. the 71st minute Arsenal goal),
        // and the timeline holds a GOAL event for every final goal.
        const finalScore = replayStateAt(REPLAY_TICK_COUNT).scores[id];
        const expected =
            finalScore === undefined ? slateGoals(id) : finalScore.a + finalScore.b;
        expect(goals).toBe(expected);
    });

    test.each(SLATE_IDS)("%s: PERIOD events only when the series reaches minute 45", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        const periods = stats.events.filter((event) => event.kind === "PERIOD");
        let finalMinute = 0;
        for (const key of ["A", "B"] as const) {
            for (const point of stats.xgSeries[key]) {
                if (point.minute > finalMinute) {
                    finalMinute = point.minute;
                }
            }
        }
        if (periods.length > 0) {
            expect(finalMinute).toBeGreaterThanOrEqual(45);
            for (const period of periods) {
                expect(period.minute).toBeLessThanOrEqual(finalMinute);
            }
        } else {
            expect(finalMinute).toBeLessThan(45);
        }
    });

    test.each(SLATE_IDS)("%s: sourceLabel is the modeled xG fixture label", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        expect(stats.sourceLabel).toBe(EXPECTED_SOURCE_LABEL);
    });
});

describe("formatScaledXg", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
        ["0", "0.00"],
        ["19200", "1.92"],
        ["10000", "1.00"],
        ["500", "0.05"],
        ["12345", "1.23"],
    ];

    test.each(cases)("formatScaledXg(%s) renders %s", (scaled, expected) => {
        expect(formatScaledXg(scaled)).toBe(expected);
    });

    test('formatScaledXg truncates 12345 by integer division (12345 / 100 = 123)', () => {
        expect(formatScaledXg("12345")).toBe("1.23");
        expect(formatScaledXg("12999")).toBe("1.29");
        expect(formatScaledXg("9999")).toBe("0.99");
    });

    test("formatScaledXg throws on non integer input", () => {
        expect(() => formatScaledXg("abc")).toThrow();
    });
});

/**
 * Phase 5g: optional MatchStats.season and MatchStats.lines coverage.
 * Validates the fixture shape (10 SeasonTeamStats fields per team,
 * record and points formulas, moneyline and total price sums),
 * the spread copy in FixtureStatsClient, and cross consistency with
 * the slate fixture.
 */
describe("phase 5g season and lines", () => {
    const ALL_SEASON_FIELDS: readonly string[] = [
        "formLast5",
        "played",
        "wins",
        "draws",
        "losses",
        "goalsFor",
        "goalsAgainst",
        "xgForScaled",
        "xgAgainstScaled",
        "points",
    ];
    const SEASON_COUNT_FIELDS = [
        "played",
        "wins",
        "draws",
        "losses",
        "goalsFor",
        "goalsAgainst",
        "points",
    ] as const;
    const SEASON_XG_FIELDS = ["xgForScaled", "xgAgainstScaled"] as const;

    const TEAM_RECORDS: ReadonlyArray<readonly [string, "home" | "away"]> =
        SLATE_IDS.flatMap(
            (id): ReadonlyArray<readonly [string, "home" | "away"]> => [
                [id, "home"],
                [id, "away"],
            ]
        );

    /** Stats row for a match id, or throws so a missing row fails loudly. */
    function statsRow(matchId: string): (typeof rawStats.stats)[number] {
        const entry = rawStats.stats.find((row) => row.matchId === matchId);
        if (entry === undefined) {
            throw new Error(`stats fixture has no entry for ${matchId}`);
        }
        return entry;
    }

    test.each(SLATE_IDS)(
        "%s: season home and away carry all 10 fields with correct types",
        (id) => {
            const entry = statsRow(id);
            expect(entry.season, `${id} season missing`).toBeDefined();
            for (const side of ["home", "away"] as const) {
                const team = entry.season[side];
                expect(
                    Object.keys(team).sort(),
                    `${id} ${side} field set`
                ).toEqual([...ALL_SEASON_FIELDS].sort());
                expect(typeof team.formLast5, `${id} ${side} formLast5`).toBe(
                    "string"
                );
                for (const field of SEASON_COUNT_FIELDS) {
                    expect(
                        Number.isInteger(team[field]),
                        `${id} ${side} ${field} integer`
                    ).toBe(true);
                }
                for (const field of SEASON_XG_FIELDS) {
                    expect(
                        typeof team[field],
                        `${id} ${side} ${field} type`
                    ).toBe("string");
                    expect(
                        /^\d+$/.test(team[field]),
                        `${id} ${side} ${field} scaled integer regex`
                    ).toBe(true);
                }
            }
        }
    );

    test.each(TEAM_RECORDS)(
        "%s %s: form is five WDL letters, record sums to played, points formula holds",
        (matchId, side) => {
            const team = statsRow(matchId).season[side];
            expect(team.formLast5, `${matchId} ${side} form`).toMatch(
                /^[WDL]{5}$/
            );
            expect(
                team.wins + team.draws + team.losses,
                `${matchId} ${side} played sum`
            ).toBe(team.played);
            expect(
                team.points,
                `${matchId} ${side} points = wins * 3 + draws`
            ).toBe(team.wins * 3 + team.draws);
        }
    );

    test.each(SLATE_IDS)(
        "%s: moneyline home plus draw plus away sums to 10000",
        (id) => {
            const moneyline = statsRow(id).lines.moneyline;
            const sum =
                BigInt(moneyline.home) +
                BigInt(moneyline.draw) +
                BigInt(moneyline.away);
            expect(sum).toBe(10000n);
        }
    );

    test.each(SLATE_IDS)(
        "%s: total over plus under sums to 10000",
        (id) => {
            const total = statsRow(id).lines.total;
            const sum = BigInt(total.over) + BigInt(total.under);
            expect(sum).toBe(10000n);
        }
    );

    test.each(SLATE_IDS)(
        "%s: total.line matches the single decimal label format",
        (id) => {
            const line = statsRow(id).lines.total.line;
            expect(line, `${id} total.line format`).toMatch(/^\d+(\.\d)?$/);
        }
    );

    test("getMatchStats passes season and lines through the copy", async () => {
        const client = await freshClient();
        const stats = await client.getMatchStats("match-ars-che");
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        expect(stats.season, "season dropped by the copy").toBeDefined();
        expect(stats.lines, "lines dropped by the copy").toBeDefined();
        if (stats.season === undefined || stats.lines === undefined) {
            return;
        }
        expect(stats.season.home.formLast5).toBe("WWDWW");
        expect(stats.lines.moneyline.home).toBe("5400");
        expect(stats.lines.total.line).toBe("2.5");
    });

    test("optional season and lines are copied, not shared between calls", async () => {
        const client = await freshClient();
        const first = await client.getMatchStats("match-ars-che");
        expect(first).not.toBeNull();
        if (first === null) {
            return;
        }
        expect(first.season).toBeDefined();
        expect(first.lines).toBeDefined();
        if (first.season === undefined || first.lines === undefined) {
            return;
        }
        const originalPoints = first.season.home.points;
        expect(originalPoints).toBe(35);

        const second = await client.getMatchStats("match-ars-che");
        expect(second).not.toBeNull();
        if (second === null) {
            return;
        }
        // Identity checks: the copy returns fresh season and lines objects,
        // so a caller cannot reach the client's stored fixture through them.
        expect(second.season).not.toBe(first.season);
        expect(second.lines).not.toBe(first.lines);

        // Mutate the returned copy. With the deep copy fix the stored fixture
        // data is untouched, so a later call still sees the original 35.
        first.season.home.points = 999;
        try {
            const third = await client.getMatchStats("match-ars-che");
            expect(third).not.toBeNull();
            expect(
                third?.season?.home.points,
                "mutation of a returned season must not leak into later calls"
            ).toBe(35);
        } finally {
            // Restore the mutated copy so an unfixed shared-reference client
            // cannot poison later tests in this file.
            first.season.home.points = originalPoints;
        }

        // Explicit sanity re-assert: the original value is still served.
        const fourth = await client.getMatchStats("match-ars-che");
        expect(fourth?.season?.home.points).toBe(35);
    });

    test.each(rawStats.stats.map((row) => row.matchId))(
        "%s: stats entry finds its slate match and home form has 5 letters",
        (matchId) => {
            const match = slate.matches.find((row) => row.id === matchId);
            expect(match, `slate fixture has no match ${matchId}`).toBeDefined();
            const entry = statsRow(matchId);
            expect(entry.season).toBeDefined();
            const homeForm = entry.season.home.formLast5;
            expect(homeForm).toHaveLength(5);
            expect(homeForm).toMatch(/^[WDL]{5}$/);
        }
    );
});

/**
 * Events timeline coverage for the MatchEvents component and the XgChart
 * event filter: extended event kinds (SHOT/SAVE/YELLOW/RED/PENALTY/SUB/
 * INJURY plus GOAL/CHANCE/PERIOD), chronological ordering, reveal events
 * beyond the replay start clock, and the split between chart relevant and
 * timeline only kinds.
 */
describe("events timeline fixture", () => {
    /** Every kind allowed by the extended XgEvent union. */
    const EXTENDED_KINDS: readonly string[] = [
        "GOAL",
        "CHANCE",
        "PERIOD",
        "SHOT",
        "SAVE",
        "YELLOW",
        "RED",
        "PENALTY",
        "SUB",
        "INJURY",
    ];

    /** Kinds the XgChart filter keeps (see src/ui/XgChart.tsx chartEvents). */
    const CHART_KINDS: readonly string[] = ["GOAL", "CHANCE", "PERIOD"];

    /** Kinds that feed the events timeline only and never the chart. */
    const TIMELINE_ONLY_KINDS: readonly string[] = [
        "SHOT",
        "SAVE",
        "YELLOW",
        "RED",
        "PENALTY",
        "SUB",
        "INJURY",
    ];

    /** Events for a match id from the raw fixture. */
    function eventsFor(matchId: string): (typeof rawStats.stats)[number]["events"] {
        const entry = rawStats.stats.find((row) => row.matchId === matchId);
        if (entry === undefined) {
            throw new Error(`stats fixture has no entry for ${matchId}`);
        }
        return entry.events;
    }

    test.each(SLATE_IDS)("%s: every event kind is within the extended union", (id) => {
        const events = eventsFor(id);
        expect(events.length).toBeGreaterThan(0);
        for (const event of events) {
            expect(
                EXTENDED_KINDS,
                `${id} minute ${event.minute} has kind ${event.kind}`
            ).toContain(event.kind);
        }
    });

    test.each(SLATE_IDS)("%s: events are chronologically non decreasing by minute", (id) => {
        const events = eventsFor(id);
        for (let i = 1; i < events.length; i++) {
            expect(
                events[i].minute,
                `${id} event ${i} (${events[i].kind}) dropped below ${events[i - 1].minute}`
            ).toBeGreaterThanOrEqual(events[i - 1].minute);
        }
    });

    test("ars-che carries reveal events beyond start clock 67 including a GOAL at 71", () => {
        const events = eventsFor("match-ars-che");
        const beyond = events.filter((event) => event.minute > 67);
        expect(beyond.length).toBeGreaterThanOrEqual(3);
        expect(
            events.some((event) => event.kind === "GOAL" && event.minute === 71),
            "ars-che 71st minute GOAL reveal event"
        ).toBe(true);
    });

    test("liv-bri carries a reveal event beyond start clock 54 (the 63 INJURY)", () => {
        const events = eventsFor("match-liv-bri");
        const beyond = events.filter((event) => event.minute > 54);
        expect(beyond.length).toBeGreaterThanOrEqual(2);
        expect(
            events.some((event) => event.kind === "INJURY" && event.minute === 63),
            "liv-bri 63rd minute INJURY reveal event"
        ).toBe(true);
    });

    test.each(SLATE_IDS)("%s: every GOAL event carries a non empty label", (id) => {
        const goals = eventsFor(id).filter((event) => event.kind === "GOAL");
        for (const goal of goals) {
            expect(
                goal.label.trim(),
                `${id} minute ${goal.minute} GOAL label`
            ).not.toBe("");
        }
    });

    test("PERIOD events exist for ars-che and liv-bri but not mci-new (clock 12 below 45)", () => {
        expect(
            eventsFor("match-ars-che").some((event) => event.kind === "PERIOD"),
            "ars-che PERIOD"
        ).toBe(true);
        expect(
            eventsFor("match-liv-bri").some((event) => event.kind === "PERIOD"),
            "liv-bri PERIOD"
        ).toBe(true);
        expect(
            eventsFor("match-mci-new").some((event) => event.kind === "PERIOD"),
            "mci-new must not have a PERIOD before minute 45"
        ).toBe(false);
    });

    test("ars-che carries both chart relevant and timeline only kinds so the chart filter is exercised", () => {
        const kinds = eventsFor("match-ars-che").map((event) => event.kind);
        const hasChartKind = kinds.some((kind) => CHART_KINDS.includes(kind));
        const hasTimelineOnlyKind = kinds.some((kind) =>
            TIMELINE_ONLY_KINDS.includes(kind)
        );
        expect(hasChartKind, "ars-che needs a GOAL/CHANCE/PERIOD for the chart").toBe(
            true
        );
        expect(
            hasTimelineOnlyKind,
            "ars-che needs a SHOT/SAVE/etc so the chart filter drops something"
        ).toBe(true);
    });
});
