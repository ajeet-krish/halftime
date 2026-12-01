/**
 * Schema v2 fixture validation for fixtures/slate-soccer-3matches.json.
 *
 * Every position must carry the enrichment fields the cockpit renders
 * (market question, market type, resolution condition). No position may
 * carry a tournamentId yet: futures markets ship in a later phase, so a
 * tournamentId slipping into the match fixture would silently move money
 * into a tournament bucket.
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

describe("slate fixture v2", () => {
    test("all six positions carry a market question ending in a question mark", () => {
        expect(positions).toHaveLength(6);
        for (const position of positions) {
            expect(typeof position.marketQuestion).toBe("string");
            const question = position.marketQuestion ?? "";
            expect(question.length).toBeGreaterThan(0);
            expect(question.endsWith("?")).toBe(true);
        }
    });

    test("all six positions declare marketType MATCH_RESULT", () => {
        expect(positions).toHaveLength(6);
        for (const position of positions) {
            expect(position.marketType).toBe("MATCH_RESULT");
        }
    });

    test("all six positions carry a non empty resolvesWhen condition", () => {
        expect(positions).toHaveLength(6);
        for (const position of positions) {
            expect(typeof position.resolvesWhen).toBe("string");
            const condition = position.resolvesWhen ?? "";
            expect(condition.trim().length).toBeGreaterThan(0);
        }
    });

    test("no position carries a tournamentId until futures ship", () => {
        expect(positions).toHaveLength(6);
        for (const position of positions) {
            expect(Object.hasOwn(position, "tournamentId")).toBe(false);
            expect(position.tournamentId).toBeUndefined();
        }
    });
});
