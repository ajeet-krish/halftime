import { describe, expect, test } from "vitest";
import { parsePositionsCsv } from "../csvImport";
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

describe("parsePositionsCsv", () => {
    test("parses valid CSV rows including quoted commas using BigInt math", () => {
        const csv = [
            "question,match,side,size,entry_price,mark_price,venue",
            '"Arsenal, Chelsea 3+ goals",Arsenal vs Chelsea,YES,25.50,0.55,0.62,polymarket',
            "Unmatched prop,,NO,10,0.40,,kalshi",
        ].join("\n");

        const { positions, errors } = parsePositionsCsv(csv, matches);
        expect(errors).toEqual([]);
        expect(positions).toHaveLength(2);
        expect(positions[0]?.marketQuestion).toBe(
            "Arsenal, Chelsea 3+ goals",
        );
        expect(positions[0]?.matchId).toBe("match-ars-che");
        expect(positions[0]?.sizeCents).toBe(2550n);
        expect(positions[0]?.entryPriceScaled).toBe("5500");
        expect(positions[0]?.markPriceScaled).toBe("6200");
        expect(positions[1]?.matchId).toBeNull();
        expect(positions[1]?.markPriceScaled).toBe("4000");
    });

    test("collects row errors for invalid prices or sides", () => {
        const csv = [
            "question,match,side,size,entry_price,mark_price,venue",
            "Bad side,match-ars-che,MAYBE,25,0.55,0.60,polymarket",
            "Bad price,match-ars-che,YES,25,1.25,0.60,polymarket",
        ].join("\n");

        const { positions, errors } = parsePositionsCsv(csv, matches);
        expect(positions).toHaveLength(0);
        expect(errors).toHaveLength(2);
    });
});
