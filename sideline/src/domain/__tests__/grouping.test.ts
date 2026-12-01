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
