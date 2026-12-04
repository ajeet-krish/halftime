import { describe, expect, test } from "vitest";
import {
    decimalDollarsToCents,
    mapPolymarketUserPositions,
} from "../polymarketPositions";
import type { Match } from "../source";

const matches: Match[] = [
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

describe("decimalDollarsToCents", () => {
    test("converts decimal dollar strings and numbers into BigInt cents", () => {
        expect(decimalDollarsToCents("25.05")).toBe(2505n);
        expect(decimalDollarsToCents(100)).toBe(10000n);
        expect(decimalDollarsToCents("0.99")).toBe(99n);
        expect(decimalDollarsToCents("-12.34")).toBe(-1234n);
        expect(decimalDollarsToCents(undefined)).toBe(0n);
    });
});

describe("mapPolymarketUserPositions", () => {
    test("maps Polymarket Data API rows to match-linked Positions", () => {
        const mapped = mapPolymarketUserPositions(
            [
                {
                    conditionId: "0xabc",
                    title: "Will Arsenal beat Chelsea?",
                    outcome: "No",
                    currentValue: "42.50",
                    avgPrice: "0.45",
                    curPrice: "0.52",
                },
            ],
            matches,
        );

        expect(mapped).toHaveLength(1);
        expect(mapped[0]?.side).toBe("NO");
        expect(mapped[0]?.matchId).toBe("match-ars-che");
        expect(mapped[0]?.sizeCents).toBe(4250n);
        expect(mapped[0]?.entryPriceScaled).toBe("4500");
        expect(mapped[0]?.markPriceScaled).toBe("5200");
        expect(mapped[0]?.venue).toBe("polymarket");
    });
});
