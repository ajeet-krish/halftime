import { describe, expect, test, vi } from "vitest";
import type { CatalogMarket } from "../../domain/discovery";
import {
    decimalProbToScaled,
    loadDiscoveryCatalogWithFallback,
    mapPolymarketEventsToCatalog,
} from "../polymarketDiscovery";
import type { Match } from "../source";

const sampleMatches: Match[] = [
    {
        id: "match-ars-che",
        competition: "Premier League",
        teamA: "Arsenal",
        teamB: "Chelsea",
        kickoffTs: 1764720000000,
        status: "LIVE",
        score: null,
    },
];

const fallbackCatalog: CatalogMarket[] = [
    {
        marketId: "sug-fallback",
        question: "Fallback market",
        marketType: "MATCH_RESULT",
        matchId: "match-ars-che",
        tournamentId: null,
        teams: ["Arsenal", "Chelsea"],
        entryPriceScaled: "5000",
        venue: "Polymarket",
        url: "https://polymarket.com/soccer",
    },
];

describe("decimalProbToScaled", () => {
    test("converts decimal probabilities using integer math and clamps bounds", () => {
        expect(decimalProbToScaled("0.47")).toBe("4700");
        expect(decimalProbToScaled(0.5)).toBe("5000");
        expect(decimalProbToScaled("0.1234")).toBe("1234");
        expect(decimalProbToScaled("1")).toBe("10000");
        expect(decimalProbToScaled("1.5")).toBe("10000");
        expect(decimalProbToScaled("-0.2")).toBe("0");
        expect(decimalProbToScaled(undefined)).toBe("0");
    });
});

describe("mapPolymarketEventsToCatalog", () => {
    test("maps active Polymarket events with specific event deep links and matchId linking", () => {
        const mapped = mapPolymarketEventsToCatalog(
            [
                {
                    id: "evt-1",
                    slug: "arsenal-vs-chelsea-total-goals",
                    title: "Arsenal vs Chelsea",
                    active: true,
                    closed: false,
                    markets: [
                        {
                            id: "m-1",
                            question: "Will there be 3+ goals in Arsenal vs Chelsea?",
                            outcomePrices: '["0.47", "0.53"]',
                        },
                    ],
                },
            ],
            sampleMatches,
        );

        expect(mapped).toHaveLength(1);
        expect(mapped[0]?.marketId).toBe("poly-m-1");
        expect(mapped[0]?.matchId).toBe("match-ars-che");
        expect(mapped[0]?.entryPriceScaled).toBe("4700");
        expect(mapped[0]?.url).toBe(
            "https://polymarket.com/event/arsenal-vs-chelsea-total-goals",
        );
    });
});

describe("loadDiscoveryCatalogWithFallback", () => {
    test("falls back to fixture catalog on HTTP error", async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            status: 502,
        });
        vi.stubGlobal("fetch", fetchMock);
        try {
            const res = await loadDiscoveryCatalogWithFallback(
                sampleMatches,
                fallbackCatalog,
            );
            expect(res.isLive).toBe(false);
            expect(res.catalog).toEqual(fallbackCatalog);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
