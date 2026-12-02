/**
 * Schema v2 fixture validation for fixtures/slate-soccer-3matches.json.
 *
 * Every position must carry the enrichment fields the cockpit renders
 * (market question, market type, resolution condition). Six positions are
 * MATCH_RESULT with no tournamentId; exactly two are FUTURES and own a
 * tournamentId, because a tournamentId slipping onto a match position would
 * silently move money out of a match bucket (and vice versa).
 */
import { describe, expect, test } from "vitest";

import slate from "../../../fixtures/slate-soccer-3matches.json";

/** Loose view of a fixture position row for schema assertions. */
interface SlateFixturePosition {
    marketId: string;
    matchId: string | null;
    marketQuestion?: string;
    marketType?: string;
    resolvesWhen?: string;
    tournamentId?: string | null;
}

const positions: SlateFixturePosition[] = slate.positions;
const matchPositions = positions.filter((p) => p.marketType === "MATCH_RESULT");
const futuresPositions = positions.filter((p) => p.marketType === "FUTURES");

describe("slate fixture v2", () => {
    test("all eight positions carry a market question ending in a question mark", () => {
        expect(positions).toHaveLength(8);
        for (const position of positions) {
            expect(typeof position.marketQuestion).toBe("string");
            const question = position.marketQuestion ?? "";
            expect(question.length).toBeGreaterThan(0);
            expect(question.endsWith("?")).toBe(true);
        }
    });

    test("six positions declare MATCH_RESULT and two declare FUTURES", () => {
        expect(positions).toHaveLength(8);
        expect(matchPositions).toHaveLength(6);
        expect(futuresPositions).toHaveLength(2);
        for (const position of matchPositions) {
            expect(position.marketType).toBe("MATCH_RESULT");
        }
        for (const position of futuresPositions) {
            expect(position.marketType).toBe("FUTURES");
        }
    });

    test("all eight positions carry a non empty resolvesWhen condition", () => {
        expect(positions).toHaveLength(8);
        for (const position of positions) {
            expect(typeof position.resolvesWhen).toBe("string");
            const condition = position.resolvesWhen ?? "";
            expect(condition.trim().length).toBeGreaterThan(0);
        }
    });

    test("only futures positions carry a tournamentId, match positions never do", () => {
        expect(positions).toHaveLength(8);
        for (const position of matchPositions) {
            expect(Object.hasOwn(position, "tournamentId")).toBe(false);
            expect(position.tournamentId).toBeUndefined();
            expect(position.matchId).not.toBeNull();
        }
        const tournamentIds = futuresPositions.map((p) => p.tournamentId);
        expect(tournamentIds).toEqual(["ucl-2027", "golden_boot"]);
        for (const position of futuresPositions) {
            expect(position.matchId).toBeNull();
        }
    });
});
