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
        expect(second.events).toHaveLength(6);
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

    test.each(SLATE_IDS)("%s: GOAL event count matches the slate scoreline", async (id) => {
        const client = await freshClient();
        const stats = await client.getMatchStats(id);
        expect(stats).not.toBeNull();
        if (stats === null) {
            return;
        }
        const goals = stats.events.filter((event) => event.kind === "GOAL").length;
        expect(goals).toBe(slateGoals(id));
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
