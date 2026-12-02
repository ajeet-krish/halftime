import { describe, expect, test } from "vitest";

import type { Match, Position } from "../../data/source";
import { computeSlateExposure } from "../exposure";
import type { GroupingResult } from "../grouping";
import { exposure_cents } from "../money";

function makeMatch(id: string, teamA: string, teamB: string, kickoffTs: number): Match {
    return {
        id,
        competition: "Premier League",
        teamA,
        teamB,
        kickoffTs,
        status: "SCHEDULED",
        score: null,
    };
}

function makePosition(marketId: string, overrides: Partial<Position> = {}): Position {
    return {
        marketId,
        matchId: null,
        eventPubkey: `EventPubkey${marketId}`,
        side: "YES",
        sizeCents: 2500n,
        entryPriceScaled: "6200",
        markPriceScaled: "6150",
        venue: "fixture",
        resolutionAuthority: "fixture-authority",
        criteriaText: "Match result: team A wins",
        disputeSignal: null,
        ...overrides,
    };
}

/** 2 match groups, 1 tournament bucket, 1 unmatched position. */
function mixedResult(): GroupingResult {
    return {
        groups: [
            {
                match: makeMatch("match-a", "Alpha FC", "Beta United", 1000),
                positions: [
                    makePosition("p-a-yes", {
                        matchId: "match-a",
                        side: "YES",
                        markPriceScaled: "7100",
                        sizeCents: 2500n,
                    }),
                    makePosition("p-a-no", {
                        matchId: "match-a",
                        side: "NO",
                        markPriceScaled: "5400",
                        sizeCents: 5000n,
                    }),
                ],
            },
            {
                match: makeMatch("match-b", "Gamma Athletic", "Delta Town", 2000),
                positions: [
                    makePosition("p-b-yes", {
                        matchId: "match-b",
                        side: "YES",
                        markPriceScaled: "6200",
                        sizeCents: 1000n,
                    }),
                ],
            },
        ],
        tournamentGroups: [
            {
                tournamentId: "ucl",
                label: "Champions League",
                positions: [
                    makePosition("p-ucl", {
                        side: "YES",
                        markPriceScaled: "1800",
                        sizeCents: 10000n,
                    }),
                ],
            },
        ],
        unmatched: [
            makePosition("p-unmatched", {
                side: "NO",
                markPriceScaled: "3200",
                sizeCents: 500n,
            }),
        ],
    };
}

describe("computeSlateExposure", () => {
    test("mixed slate: total equals sum of buckets equals yes plus no, in group, tournament, unmatched order", () => {
        const exposure = computeSlateExposure(mixedResult());

        // hand computed per position: mark_scaled * size_cents / 10000
        // 7100*2500/10000 = 1775, 5400*5000/10000 = 2700, 6200*1000/10000 = 620
        // 1800*10000/10000 = 1800, 3200*500/10000 = 160
        expect(exposure.buckets.map((bucket) => bucket.exposureCents)).toEqual([
            4475n,
            620n,
            1800n,
            160n,
        ]);

        // bucket order follows groups, then tournaments, then unmatched
        expect(exposure.buckets.map((bucket) => bucket.key)).toEqual([
            "match-a",
            "match-b",
            "ucl",
            "unmatched",
        ]);
        expect(exposure.buckets.map((bucket) => bucket.label)).toEqual([
            "Alpha FC vs Beta United",
            "Gamma Athletic vs Delta Town",
            "Champions League",
            "Unmatched",
        ]);

        // the invariant: total === sum of buckets === yes + no, all bigint
        const sumOfBuckets = exposure.buckets.reduce(
            (accumulator, bucket) => accumulator + bucket.exposureCents,
            0n,
        );
        expect(exposure.totalCents).toBe(7055n);
        expect(exposure.totalCents).toBe(sumOfBuckets);
        expect(exposure.yesCents + exposure.noCents).toBe(exposure.totalCents);
        expect(exposure.yesCents).toBe(4195n);
        expect(exposure.noCents).toBe(2860n);
        expect(typeof exposure.totalCents).toBe("bigint");
        expect(typeof exposure.yesCents).toBe("bigint");
        expect(typeof exposure.noCents).toBe("bigint");
    });

    test("empty unmatched, empty match group, and empty tournament group are omitted from buckets", () => {
        const result: GroupingResult = {
            groups: [
                {
                    match: makeMatch("match-a", "Alpha FC", "Beta United", 1000),
                    positions: [
                        makePosition("p1", {
                            matchId: "match-a",
                            markPriceScaled: "10000",
                            sizeCents: 100n,
                        }),
                    ],
                },
                {
                    match: makeMatch("match-b", "Gamma Athletic", "Delta Town", 2000),
                    positions: [],
                },
            ],
            tournamentGroups: [
                { tournamentId: "epl", label: "Premier League", positions: [] },
                {
                    tournamentId: "ucl",
                    label: "Champions League",
                    positions: [
                        makePosition("p2", { markPriceScaled: "10000", sizeCents: 200n }),
                    ],
                },
            ],
            unmatched: [],
        };

        const exposure = computeSlateExposure(result);

        expect(exposure.buckets.map((bucket) => bucket.key)).toEqual(["match-a", "ucl"]);
        // 10000*100/10000 = 100, 10000*200/10000 = 200
        expect(exposure.totalCents).toBe(300n);
        expect(exposure.yesCents).toBe(300n);
        expect(exposure.noCents).toBe(0n);
        expect(exposure.buckets.some((bucket) => bucket.key === "unmatched")).toBe(false);
    });

    test("exposure math spot check: mark 7100 size 2500 gives 1775 cents", () => {
        const result: GroupingResult = {
            groups: [
                {
                    match: makeMatch("match-a", "Alpha FC", "Beta United", 1000),
                    positions: [
                        makePosition("p1", {
                            matchId: "match-a",
                            side: "YES",
                            markPriceScaled: "7100",
                            sizeCents: 2500n,
                        }),
                    ],
                },
            ],
            tournamentGroups: [],
            unmatched: [],
        };

        const exposure = computeSlateExposure(result);

        // money.ts formula, written out by hand: mark_scaled * size_cents / PRICE_SCALE
        const manual = 7100n * 2500n / 10000n;
        expect(manual).toBe(1775n);
        expect(exposure.totalCents).toBe(manual);
        expect(exposure.buckets[0]?.exposureCents).toBe(1775n);
        expect(exposure.yesCents).toBe(1775n);
        expect(exposure.noCents).toBe(0n);

        // truncation case agrees with money.exposure_cents: 6150*2500/10000 = 1537.5 -> 1537
        expect(6150n * 2500n / 10000n).toBe(1537n);
        expect(exposure_cents(6150n, 2500n)).toBe(1537n);
    });

    test("empty grouping result yields all zeros and no buckets", () => {
        const exposure = computeSlateExposure({
            groups: [],
            tournamentGroups: [],
            unmatched: [],
        });

        expect(exposure.totalCents).toBe(0n);
        expect(exposure.buckets).toEqual([]);
        expect(exposure.yesCents).toBe(0n);
        expect(exposure.noCents).toBe(0n);
    });
});
