import { describe, expect, test, vi } from "vitest";
import {
    fetchTodaysLiveSoccerBoard,
    mapEspnScoreboardEventToMatch,
} from "../espnBoard";

describe("mapEspnScoreboardEventToMatch", () => {
    test("maps LIVE ESPN scoreboard event into Match", () => {
        const match = mapEspnScoreboardEventToMatch(
            {
                id: "704123",
                date: "2026-12-04T20:00Z",
                status: {
                    displayClock: "68'",
                    type: { state: "in", shortDetail: "68'" },
                },
                competitions: [
                    {
                        competitors: [
                            {
                                homeAway: "home",
                                score: "2",
                                team: { shortDisplayName: "Arsenal" },
                            },
                            {
                                homeAway: "away",
                                score: "1",
                                team: { shortDisplayName: "Chelsea" },
                            },
                        ],
                    },
                ],
            },
            "Premier League",
        );

        expect(match?.id).toBe("espn-704123");
        expect(match?.status).toBe("LIVE");
        expect(match?.score?.a).toBe(2);
        expect(match?.score?.b).toBe(1);
        expect(match?.score?.clockLabel).toBe("68'");
    });
});

describe("fetchTodaysLiveSoccerBoard", () => {
    test("pairs ESPN matches with Polymarket markets and deep links", async () => {
        const fetchMock = vi.fn().mockImplementation((url: string) => {
            if (url.includes("site.api.espn.com")) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        events: [
                            {
                                id: "101",
                                date: "2026-12-04T20:00Z",
                                status: {
                                    displayClock: "42'",
                                    type: { state: "in" },
                                },
                                competitions: [
                                    {
                                        competitors: [
                                            {
                                                homeAway: "home",
                                                score: "1",
                                                team: { shortDisplayName: "Arsenal" },
                                            },
                                            {
                                                homeAway: "away",
                                                score: "0",
                                                team: { shortDisplayName: "Chelsea" },
                                            },
                                        ],
                                    },
                                ],
                            },
                        ],
                    }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: async () => [
                    {
                        id: "poly-e1",
                        slug: "arsenal-vs-chelsea-winner",
                        title: "Arsenal vs Chelsea",
                        active: true,
                        closed: false,
                        markets: [
                            {
                                id: "m-ars",
                                question: "Will Arsenal beat Chelsea?",
                                outcomePrices: '["0.64", "0.36"]',
                            },
                        ],
                    },
                ],
            });
        });
        vi.stubGlobal("fetch", fetchMock);
        try {
            const res = await fetchTodaysLiveSoccerBoard([
                { slug: "eng.1", label: "Premier League" },
            ]);
            expect(res.espnOk).toBe(true);
            expect(res.polymarketOk).toBe(true);
            expect(res.fixtures).toHaveLength(1);
            expect(res.fixtures[0]?.markets).toHaveLength(1);
            expect(res.fixtures[0]?.markets[0]?.url).toBe(
                "https://polymarket.com/event/arsenal-vs-chelsea-winner",
            );
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
