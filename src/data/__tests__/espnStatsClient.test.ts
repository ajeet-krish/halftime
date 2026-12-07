import { describe, expect, test, vi } from "vitest";
import {
    fetchLiveStatsForMatches,
    findMatchingEspnEvent,
    mapEspnSummaryToMatchStats,
    percentStrToScaled,
} from "../espnStatsClient";
import type { Match } from "../source";
import type { MatchStats, StatsSource } from "../statsSource";

const liveMatch: Match = {
    id: "match-ars-che",
    competition: "Premier League",
    teamA: "Arsenal",
    teamB: "Chelsea",
    kickoffTs: 1764720000000,
    status: "LIVE",
    score: {
        a: 1,
        b: 0,
        clockLabel: "62'",
        sourceLabel: "fixture",
        lastUpdatedTs: 1764720000000,
    },
};

const scheduledMatch: Match = {
    ...liveMatch,
    id: "match-liv-bri",
    teamA: "Liverpool",
    teamB: "Brighton",
    status: "SCHEDULED",
    score: null,
};

const fallbackStats: MatchStats = {
    matchId: "match-ars-che",
    home: {
        possessionScaled: "5000",
        shots: 5,
        shotsOnTarget: 2,
        corners: 3,
        fouls: 4,
        xgScaled: "8000",
    },
    away: {
        possessionScaled: "5000",
        shots: 4,
        shotsOnTarget: 1,
        corners: 2,
        fouls: 6,
        xgScaled: "4000",
    },
    xgSeries: { A: [], B: [] },
    events: [],
    sourceLabel: "modeled xG, fixture data",
    lastUpdatedTs: 1764720000000,
};

const mockFallback: StatsSource = {
    mode: "fixture",
    getMatchStats: async (matchId: string) => ({
        ...fallbackStats,
        matchId,
    }),
};

describe("percentStrToScaled", () => {
    test("parses integer, decimal, and invalid percentage strings without floats", () => {
        expect(percentStrToScaled("100%")).toBe("10000");
        expect(percentStrToScaled("58%")).toBe("5800");
        expect(percentStrToScaled("58.5%")).toBe("5850");
        expect(percentStrToScaled("")).toBe("0");
        expect(percentStrToScaled(undefined)).toBe("0");
        expect(percentStrToScaled("N/A")).toBe("0");
    });
});

describe("findMatchingEspnEvent", () => {
    test("matches event when both teamA and teamB match ESPN competitors", () => {
        const events = [
            {
                id: "999",
                competitions: [
                    {
                        competitors: [
                            { homeAway: "home", team: { displayName: "Arsenal FC" } },
                            { homeAway: "away", team: { displayName: "Chelsea FC" } },
                        ],
                    },
                ],
            },
        ];
        expect(findMatchingEspnEvent(liveMatch, events)?.id).toBe("999");
        expect(findMatchingEspnEvent(scheduledMatch, events)).toBeNull();
    });
});

describe("mapEspnSummaryToMatchStats", () => {
    test("maps boxscore stats and key events with zero live xG", () => {
        const stats = mapEspnSummaryToMatchStats("match-ars-che", {
            boxscore: {
                teams: [
                    {
                        homeAway: "home",
                        team: { id: "1" },
                        statistics: [
                            { name: "possessionPct", displayValue: "61.5%" },
                            { name: "totalShots", displayValue: "12" },
                            { name: "shotsOnTarget", displayValue: "5" },
                            { name: "wonCorners", displayValue: "6" },
                            { name: "foulsCommitted", displayValue: "7" },
                        ],
                    },
                    {
                        homeAway: "away",
                        team: { id: "2" },
                        statistics: [
                            { name: "possessionPct", displayValue: "38.5%" },
                            { name: "totalShots", displayValue: "6" },
                            { name: "shotsOnTarget", displayValue: "2" },
                            { name: "wonCorners", displayValue: "3" },
                            { name: "foulsCommitted", displayValue: "9" },
                        ],
                    },
                ],
            },
            keyEvents: [
                {
                    clock: { displayValue: "23'", value: 1380 },
                    type: { text: "Goal" },
                    team: { id: "1" },
                    shortText: "Saka 23'",
                },
                {
                    clock: { displayValue: "51'", value: 3060 },
                    type: { text: "Yellow Card" },
                    team: { id: "2" },
                    shortText: "Caicedo 51'",
                },
            ],
        });

        expect(stats.home.possessionScaled).toBe("6150");
        expect(stats.home.shots).toBe(12);
        expect(stats.home.xgScaled).toBe("0");
        expect(stats.away.possessionScaled).toBe("3850");
        expect(stats.events).toHaveLength(2);
        expect(stats.events[0]?.kind).toBe("GOAL");
        expect(stats.events[1]?.team).toBe("B");
        expect(stats.sourceLabel).toBe("ESPN live stats (no live xG)");
    });

    test("extracts season record and formLast5 from header competitors and maps SHOT/SAVE events", () => {
        const stats = mapEspnSummaryToMatchStats("espn-123", {
            header: {
                competitions: [
                    {
                        competitors: [
                            {
                                homeAway: "home",
                                record: [{ type: "total", summary: "10-4-2" }],
                                form: "WWDLW",
                            },
                            {
                                homeAway: "away",
                                record: [{ type: "total", summary: "7-5-4" }],
                                form: "LDLWW",
                            },
                        ],
                    },
                ],
            },
            keyEvents: [
                {
                    clock: { displayValue: "14'" },
                    type: { text: "Shot on Goal" },
                    team: { id: "1" },
                    shortText: "Effort on goal",
                },
                {
                    clock: { displayValue: "15'" },
                    type: { text: "Save" },
                    team: { id: "2" },
                    shortText: "Keeper save",
                },
            ],
        });

        expect(stats.season?.home.wins).toBe(10);
        expect(stats.season?.home.draws).toBe(4);
        expect(stats.season?.home.losses).toBe(2);
        expect(stats.season?.home.points).toBe(34);
        expect(stats.season?.home.formLast5).toBe("WWDLW");
        expect(stats.season?.away.points).toBe(26);
        expect(stats.season?.away.formLast5).toBe("LDLWW");
        expect(stats.events.map((e) => e.kind)).toEqual(["SHOT", "SAVE"]);
    });
});

describe("fetchLiveStatsForMatches", () => {
    test("uses live ESPN for LIVE matches and falls back to FixtureStatsClient on error or non-live", async () => {
        const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
        vi.stubGlobal("fetch", fetchMock);
        try {
            const out = await fetchLiveStatsForMatches(
                [liveMatch, scheduledMatch],
                mockFallback,
                ["eng.1"],
            );
            expect(out["match-ars-che"]?.sourceLabel).toBe("modeled xG, fixture data");
            expect(out["match-liv-bri"]?.sourceLabel).toBe("modeled xG, fixture data");
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
