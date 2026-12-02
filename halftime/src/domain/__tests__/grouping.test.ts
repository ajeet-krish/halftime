import { describe, expect, test } from "vitest";

import type { Match, Position } from "../../data/source";
import { groupPositions, groupingSummary } from "../grouping";

function makeMatch(id: string, kickoffTs: number): Match {
    return {
        id,
        competition: "Premier League",
        teamA: "Alpha FC",
        teamB: "Beta United",
        kickoffTs,
        status: "SCHEDULED",
        score: null,
    };
}

function makePosition(marketId: string, matchId: string | null): Position {
    return {
        marketId,
        matchId,
        eventPubkey: `EventPubkey${marketId}`,
        side: "YES",
        sizeCents: 2500n,
        entryPriceScaled: "6200",
        markPriceScaled: "6150",
        venue: "fixture",
        resolutionAuthority: "fixture-authority",
        criteriaText: "Match result: team A wins",
        disputeSignal: null,
    };
}

/** FUTURES position; pass a tournamentId of undefined or "" to hit the unmatched path. */
function makeFuturesPosition(
    marketId: string,
    tournamentId: string | undefined,
    matchId: string | null = null
): Position {
    return {
        ...makePosition(marketId, matchId),
        marketType: "FUTURES",
        tournamentId,
    };
}

describe("groupPositions", () => {
    test("six positions across three matches produce exactly three groups", () => {
        const matches = [
            makeMatch("m-early", 1000),
            makeMatch("m-mid", 2000),
            makeMatch("m-late", 3000),
        ];
        // distribution: 2 on m-early, 3 on m-mid, 1 on m-late
        const positions = [
            makePosition("p1", "m-early"),
            makePosition("p2", "m-early"),
            makePosition("p3", "m-mid"),
            makePosition("p4", "m-mid"),
            makePosition("p5", "m-mid"),
            makePosition("p6", "m-late"),
        ];

        const result = groupPositions(matches, positions);

        expect(result.groups).toHaveLength(3);
        expect(result.groups.map((group) => group.match.id)).toEqual([
            "m-early",
            "m-mid",
            "m-late",
        ]);
        expect(result.groups.map((group) => group.positions.length)).toEqual([2, 3, 1]);

        const summary = groupingSummary(result);
        expect(summary.matchCount).toBe(3);
        expect(summary.positionCount).toBe(6);
        expect(summary.unmatchedCount).toBe(0);
    });

    test("a position with null matchId lands in unmatched and is not dropped", () => {
        const matches = [makeMatch("m-a", 1000), makeMatch("m-b", 2000)];
        const positions = [
            makePosition("p1", "m-a"),
            makePosition("p2", "m-b"),
            makePosition("p3", "m-a"),
            makePosition("p4", null),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(summary.matchCount).toBe(2);
        expect(summary.unmatchedCount).toBe(1);
        expect(summary.positionCount).toBe(4);
        expect(result.unmatched.map((position) => position.marketId)).toEqual(["p4"]);
        expect(result.unmatched.map((position) => position.matchId)).toEqual([null]);
    });

    test("a position whose matchId is not in matches goes to unmatched", () => {
        const matches = [makeMatch("m-a", 1000), makeMatch("m-b", 2000)];
        const positions = [
            makePosition("p1", "m-a"),
            makePosition("p2", "m-ghost"),
            makePosition("p3", "m-b"),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(summary.matchCount).toBe(2);
        expect(summary.positionCount).toBe(3);
        expect(summary.unmatchedCount).toBe(1);
        expect(result.unmatched.map((position) => position.marketId)).toEqual(["p2"]);
        expect(result.groups.map((group) => group.match.id)).toEqual(["m-a", "m-b"]);
    });

    test("groups are ordered by kickoffTs ascending regardless of input order", () => {
        // matches deliberately listed out of kickoff order
        const matches = [
            makeMatch("m-late", 3000),
            makeMatch("m-early", 1000),
            makeMatch("m-mid", 2000),
        ];
        const positions = [
            makePosition("p-late", "m-late"),
            makePosition("p-early", "m-early"),
            makePosition("p-mid", "m-mid"),
        ];

        const result = groupPositions(matches, positions);

        expect(result.groups.map((group) => group.match.id)).toEqual([
            "m-early",
            "m-mid",
            "m-late",
        ]);
        expect(result.groups.map((group) => group.match.kickoffTs)).toEqual([
            1000,
            2000,
            3000,
        ]);
        // the matches input itself keeps its original order
        expect(matches.map((match) => match.id)).toEqual([
            "m-late",
            "m-early",
            "m-mid",
        ]);
    });

    test("does not mutate the matches or positions input arrays", () => {
        const matches = [makeMatch("m-b", 2000), makeMatch("m-a", 1000)];
        const positions = [
            makePosition("p1", "m-a"),
            makePosition("p2", "m-b"),
            makePosition("p3", "m-a"),
            makePosition("p4", null),
            makePosition("p5", "m-ghost"),
        ];
        const matchesBefore = structuredClone(matches);
        const positionsBefore = structuredClone(positions);

        const result = groupPositions(matches, positions);

        expect(matches).toEqual(matchesBefore);
        expect(positions).toEqual(positionsBefore);
        expect(matches.map((match) => match.id)).toEqual(["m-b", "m-a"]);
        expect(positions.map((position) => position.marketId)).toEqual([
            "p1",
            "p2",
            "p3",
            "p4",
            "p5",
        ]);

        // sanity: every input position is still accounted for exactly once
        const summary = groupingSummary(result);
        expect(summary.matchCount).toBe(2);
        expect(summary.unmatchedCount).toBe(2);
        expect(summary.positionCount).toBe(5);
    });
});

describe("futures axis", () => {
    test("two futures positions with one tournamentId share a single tournament bucket", () => {
        const matches = [makeMatch("m-early", 1000), makeMatch("m-mid", 2000)];
        const positions = [
            makePosition("p1", "m-early"),
            makePosition("p2", "m-mid"),
            makeFuturesPosition("f1", "ucl-2027"),
            makeFuturesPosition("f2", "ucl-2027"),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(result.tournamentGroups).toHaveLength(1);
        const bucket = result.tournamentGroups[0];
        expect(bucket.tournamentId).toBe("ucl-2027");
        expect(bucket.positions.map((position) => position.marketId)).toEqual(["f1", "f2"]);

        // match groups are unaffected by the futures rows
        expect(result.groups.map((group) => group.match.id)).toEqual(["m-early", "m-mid"]);
        expect(result.groups.map((group) => group.positions.length)).toEqual([1, 1]);
        expect(result.unmatched).toEqual([]);

        expect(summary.matchCount).toBe(2);
        expect(summary.tournamentCount).toBe(1);
        expect(summary.positionCount).toBe(4);
        expect(summary.unmatchedCount).toBe(0);
    });

    test("a futures position with a missing tournamentId goes to unmatched", () => {
        const matches = [makeMatch("m-a", 1000)];
        const positions = [
            makePosition("p1", "m-a"),
            makeFuturesPosition("f1", undefined),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(result.tournamentGroups).toEqual([]);
        expect(result.unmatched.map((position) => position.marketId)).toEqual(["f1"]);
        expect(summary.tournamentCount).toBe(0);
        expect(summary.unmatchedCount).toBe(1);
        expect(summary.positionCount).toBe(2);
    });

    test("a futures position with an empty string tournamentId goes to unmatched", () => {
        const matches = [makeMatch("m-a", 1000)];
        const positions = [
            makePosition("p1", "m-a"),
            makeFuturesPosition("f1", ""),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(result.tournamentGroups).toEqual([]);
        expect(result.unmatched.map((position) => position.marketId)).toEqual(["f1"]);
        expect(summary.tournamentCount).toBe(0);
        expect(summary.unmatchedCount).toBe(1);
        expect(summary.positionCount).toBe(2);
    });

    test("futures takes precedence: a futures position with a valid matchId joins the tournament bucket", () => {
        const matches = [makeMatch("m-a", 1000), makeMatch("m-b", 2000)];
        const positions = [
            makePosition("p1", "m-a"),
            makeFuturesPosition("f1", "epl", "m-a"),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(result.tournamentGroups).toHaveLength(1);
        expect(result.tournamentGroups[0].tournamentId).toBe("epl");
        expect(result.tournamentGroups[0].positions.map((position) => position.marketId)).toEqual([
            "f1",
        ]);
        // the match group exists but holds only the non futures position
        expect(result.groups.map((group) => group.match.id)).toEqual(["m-a"]);
        expect(result.groups[0].positions.map((position) => position.marketId)).toEqual(["p1"]);
        expect(result.unmatched).toEqual([]);
        expect(summary.matchCount).toBe(1);
        expect(summary.tournamentCount).toBe(1);
        expect(summary.positionCount).toBe(2);
    });

    test("tournamentId is ignored for non futures positions", () => {
        const matches = [makeMatch("m-a", 1000)];
        const positions = [
            {
                ...makePosition("p1", "m-a"),
                marketType: "MATCH_RESULT" as const,
                tournamentId: "ucl-2027",
            },
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        expect(result.tournamentGroups).toEqual([]);
        expect(result.groups.map((group) => group.match.id)).toEqual(["m-a"]);
        expect(result.groups[0].positions.map((position) => position.marketId)).toEqual(["p1"]);
        expect(result.unmatched).toEqual([]);
        expect(summary.tournamentCount).toBe(0);
        expect(summary.matchCount).toBe(1);
        expect(summary.positionCount).toBe(1);
    });

    test("tournament buckets are sorted by tournamentId ascending", () => {
        const matches = [makeMatch("m-a", 1000)];
        const positions = [
            makePosition("p1", "m-a"),
            // inserted deliberately out of tournamentId order
            makeFuturesPosition("f1", "ucl-2027"),
            makeFuturesPosition("f2", "epl-2026"),
        ];

        const result = groupPositions(matches, positions);

        expect(result.tournamentGroups.map((group) => group.tournamentId)).toEqual([
            "epl-2026",
            "ucl-2027",
        ]);
        // the inputs keep their original order
        expect(positions.map((position) => position.marketId)).toEqual(["p1", "f1", "f2"]);
    });

    test("tournament labels map the id head segment and fall back to the raw id", () => {
        const matches = [makeMatch("m-a", 1000)];
        const positions = [
            makeFuturesPosition("f1", "ucl"),
            makeFuturesPosition("f2", "epl"),
            makeFuturesPosition("f3", "golden_boot"),
            makeFuturesPosition("f4", "ucl-2027"),
            makeFuturesPosition("f5", "seriea-2026"),
        ];

        const result = groupPositions(matches, positions);

        const labelById = new Map(
            result.tournamentGroups.map((group) => [group.tournamentId, group.label])
        );
        expect(labelById.get("ucl")).toBe("Champions League");
        expect(labelById.get("epl")).toBe("Premier League");
        expect(labelById.get("golden_boot")).toBe("Golden Boot");
        // season-suffixed ids resolve through the head segment, with no year appended
        expect(labelById.get("ucl-2027")).toBe("Champions League");
        // unknown head segments keep the raw full id
        expect(labelById.get("seriea-2026")).toBe("seriea-2026");
    });

    test("does not mutate matches or positions on the futures path", () => {
        const matches = [makeMatch("m-b", 2000), makeMatch("m-a", 1000)];
        const positions = [
            makePosition("p1", "m-a"),
            makeFuturesPosition("f1", "ucl-2027"),
            makeFuturesPosition("f2", ""),
            makeFuturesPosition("f3", undefined, "m-b"),
            makePosition("p2", null),
        ];
        const matchesBefore = structuredClone(matches);
        const positionsBefore = structuredClone(positions);

        const result = groupPositions(matches, positions);

        expect(matches).toEqual(matchesBefore);
        expect(positions).toEqual(positionsBefore);
        expect(matches.map((match) => match.id)).toEqual(["m-b", "m-a"]);
        expect(positions.map((position) => position.marketId)).toEqual([
            "p1",
            "f1",
            "f2",
            "f3",
            "p2",
        ]);

        const summary = groupingSummary(result);
        expect(summary.matchCount).toBe(1);
        expect(summary.tournamentCount).toBe(1);
        expect(summary.unmatchedCount).toBe(3);
        expect(summary.positionCount).toBe(5);
    });

    test("positionCount accounts for every input exactly once across all three buckets", () => {
        const matches = [makeMatch("m-a", 1000), makeMatch("m-b", 2000)];
        const positions = [
            makePosition("p1", "m-a"),
            makePosition("p2", "m-b"),
            makePosition("p3", null),
            makeFuturesPosition("f1", "ucl-2027"),
            makeFuturesPosition("f2", "epl-2026"),
            makeFuturesPosition("f3", undefined),
        ];

        const result = groupPositions(matches, positions);
        const summary = groupingSummary(result);

        const inGroups = result.groups.reduce((sum, group) => sum + group.positions.length, 0);
        const inTournaments = result.tournamentGroups.reduce(
            (sum, group) => sum + group.positions.length,
            0
        );

        expect(inGroups + inTournaments + result.unmatched.length).toBe(positions.length);
        expect(summary.positionCount).toBe(positions.length);
        expect(summary.matchCount).toBe(2);
        expect(summary.tournamentCount).toBe(2);
        expect(summary.unmatchedCount).toBe(2);

        // each input marketId appears in exactly one bucket
        const bucketedIds = [
            ...result.groups.flatMap((group) => group.positions.map((p) => p.marketId)),
            ...result.tournamentGroups.flatMap((group) => group.positions.map((p) => p.marketId)),
            ...result.unmatched.map((position) => position.marketId),
        ].sort();
        expect(bucketedIds).toEqual(positions.map((position) => position.marketId).sort());
    });
});
