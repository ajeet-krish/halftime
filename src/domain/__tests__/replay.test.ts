/**
 * Tests for src/domain/replay.ts: the deterministic fixture replay.
 *
 * Covers the pure fold replayStateAt (empty base at tick 0 and negative
 * ticks, monotonic accumulation, cumulative per key overwrite, hold after
 * the last event), the copy-on-write applyReplay over Match[] and Position[],
 * the replayScore helper (clock-only overrides keep a and b, a null score
 * builds a fresh "fixture" score), the hand computed PnL consequence of the
 * scripted Arsenal goal, and the timeline invariants of REPLAY_EVENTS with
 * REPLAY_TICK_COUNT.
 */
import { describe, expect, test } from "vitest";

import slate from "../../../fixtures/slate-soccer-3matches.json";
import type { Match, Position } from "../../data/source";
import { parse_scaled, pnl_cents } from "../money";
import { applyReplay, REPLAY_EVENTS, REPLAY_TICK_COUNT, replayStateAt } from "../replay";

/** JSON facing position row (sizeCents is a decimal string in the fixture). */
type FixtureRow = Omit<Position, "sizeCents"> & { sizeCents: string };

/**
 * Fixture matches as the app sees them. Mirrors FixtureClient.getMatches:
 * a fresh copy per call so tests cannot leak into the imported JSON module.
 */
function fixtureMatches(): Match[] {
    const rows = slate.matches as unknown as Match[];
    return rows.map((match) => ({ ...match }));
}

/**
 * Fixture positions with sizeCents parsed from the JSON decimal string to
 * bigint. Mirrors FixtureClient.getPositions (fixtureClient.ts).
 */
function fixturePositions(): Position[] {
    const rows = slate.positions as unknown as FixtureRow[];
    return rows.map((row) => ({ ...row, sizeCents: BigInt(row.sizeCents) }));
}

function matchById(matches: Match[], id: string): Match {
    const found = matches.find((match) => match.id === id);
    if (found === undefined) {
        throw new Error(`no match with id ${id}`);
    }
    return found;
}

function positionById(positions: Position[], marketId: string): Position {
    const found = positions.find((position) => position.marketId === marketId);
    if (found === undefined) {
        throw new Error(`no position with marketId ${marketId}`);
    }
    return found;
}

/** Everything except the mark, so "only markPriceScaled changed" is one assertion. */
function withoutMark(position: Position): Record<string, unknown> {
    const copy: Record<string, unknown> = { ...position };
    delete copy.markPriceScaled;
    return copy;
}

/** Everything except the score, so "only score changed" is one assertion. */
function withoutScore(match: Match): Record<string, unknown> {
    const copy: Record<string, unknown> = { ...match };
    delete copy.score;
    return copy;
}

/** Unrealized PnL of a position from its current strings, via the money engine. */
function pnlFor(position: Position): bigint {
    return pnl_cents(
        parse_scaled(position.entryPriceScaled),
        parse_scaled(position.markPriceScaled),
        position.sizeCents
    );
}

describe("replayStateAt: base state", () => {
    test("tick 0 has no scores, no marks, and no labels", () => {
        expect(replayStateAt(0)).toEqual({ scores: {}, marks: {}, firedLabels: [] });
    });

    test("negative ticks are also empty (before the first event at tick 2)", () => {
        expect(replayStateAt(-1)).toEqual({ scores: {}, marks: {}, firedLabels: [] });
        expect(replayStateAt(-100)).toEqual({ scores: {}, marks: {}, firedLabels: [] });
    });
});

describe("replayStateAt: monotonic accumulation and final hold", () => {
    test("tick 3 includes the tick 2 event but none of the tick 4 or tick 6 marks", () => {
        const state = replayStateAt(3);

        // tick 2 landed
        expect(state.scores["match-liv-bri"]).toEqual({ a: 2, b: 0, clockLabel: "55'" });
        expect(state.marks["mkt-liv-bri-1"]).toBe("8150");
        expect(state.firedLabels.map((entry) => entry.label)).toEqual(["55' Chance Brighton"]);

        // tick 4 and tick 6 have not landed
        expect(state.marks["mkt-mci-new-1"]).toBeUndefined();
        expect(state.marks["mkt-ars-che-1"]).toBeUndefined();
        expect(state.scores["match-mci-new"]).toBeUndefined();
        expect(state.scores["match-ars-che"]).toBeUndefined();
    });

    test("the tick 4 mark appears exactly at tick 4", () => {
        expect(replayStateAt(3).marks["mkt-mci-new-1"]).toBeUndefined();
        expect(replayStateAt(4).marks["mkt-mci-new-1"]).toBe("5450");
        expect(replayStateAt(4).scores["match-mci-new"]).toEqual({ a: 0, b: 0, clockLabel: "14'" });
    });

    test("state holds after the last event: tick 10 deep equals tick 8", () => {
        expect(replayStateAt(10)).toEqual(replayStateAt(8));
        // beyond the declared tick count holds too
        expect(replayStateAt(99)).toEqual(replayStateAt(8));
    });

    test("fired labels accumulate in event order up to the tick", () => {
        expect(replayStateAt(6).firedLabels).toEqual([
            { matchId: "match-liv-bri", label: "55' Chance Brighton", tick: 2 },
            { matchId: "match-mci-new", label: "14' City pressing", tick: 4 },
            { matchId: "match-ars-che", label: "71' GOAL Arsenal", tick: 6 },
        ]);
        expect(replayStateAt(8).firedLabels).toHaveLength(4);
    });
});

describe("replayStateAt: the scripted goal at tick 6", () => {
    test("arsenal chelsea score becomes 2-1 at 71 minutes", () => {
        expect(replayStateAt(6).scores["match-ars-che"]).toEqual({
            a: 2,
            b: 1,
            clockLabel: "71'",
        });
    });

    test("all three arsenal chelsea markets carry their scripted marks", () => {
        const marks = replayStateAt(6).marks;
        expect(marks["mkt-ars-che-1"]).toBe("8400");
        expect(marks["mkt-ars-che-2"]).toBe("3600");
        expect(marks["mkt-ars-che-3"]).toBe("4100");
    });

    test("earlier events remain applied at tick 6 (cumulative fold)", () => {
        const state = replayStateAt(6);
        expect(state.marks["mkt-liv-bri-1"]).toBe("8150");
        expect(state.marks["mkt-mci-new-1"]).toBe("5450");
        expect(state.scores["match-liv-bri"]).toEqual({ a: 2, b: 0, clockLabel: "55'" });
        expect(state.scores["match-mci-new"]).toEqual({ a: 0, b: 0, clockLabel: "14'" });
    });
});

describe("replayStateAt: cumulative overwrite per key", () => {
    test("mkt-liv-bri-1 holds the tick 2 value through tick 5, then the tick 8 value at tick 9", () => {
        expect(replayStateAt(5).marks["mkt-liv-bri-1"]).toBe("8150");
        expect(replayStateAt(8).marks["mkt-liv-bri-1"]).toBe("7900");
        expect(replayStateAt(9).marks["mkt-liv-bri-1"]).toBe("7900");
    });

    test("liv-bri clock only overwrite keeps a and b: 55' at tick 5, 63' at tick 9", () => {
        expect(replayStateAt(5).scores["match-liv-bri"]).toEqual({
            a: 2,
            b: 0,
            clockLabel: "55'",
        });
        expect(replayStateAt(9).scores["match-liv-bri"]).toEqual({
            a: 2,
            b: 0,
            clockLabel: "63'",
        });
    });
});

describe("applyReplay: copy-on-write semantics", () => {
    test("returns new arrays and new objects; inputs unchanged (structuredClone compare)", () => {
        const matches = fixtureMatches();
        const positions = fixturePositions();
        const matchesBefore = structuredClone(matches);
        const positionsBefore = structuredClone(positions);
        const state = replayStateAt(6);

        const outMatches = applyReplay(matches, state);
        const outPositions = applyReplay(positions, state);

        expect(outMatches).not.toBe(matches);
        expect(outPositions).not.toBe(positions);
        for (const outMatch of outMatches) {
            expect(outMatch).not.toBe(matches[outMatches.indexOf(outMatch)]);
        }
        for (const outPosition of outPositions) {
            expect(outPosition).not.toBe(positions[outPositions.indexOf(outPosition)]);
        }

        expect(matches).toEqual(matchesBefore);
        expect(positions).toEqual(positionsBefore);
    });

    test("overrides apply (score 2-1, mark moved) while non overridden rows keep original values", () => {
        const matches = fixtureMatches();
        const positions = fixturePositions();

        const outMatches = applyReplay(matches, replayStateAt(6));
        const outPositions = applyReplay(positions, replayStateAt(6));

        // overridden score and mark
        expect(matchById(outMatches, "match-ars-che").score).toEqual({
            a: 2,
            b: 1,
            clockLabel: "71'",
            sourceLabel: "fixture",
            lastUpdatedTs: 1772890800000,
        });
        expect(positionById(outPositions, "mkt-ars-che-1").markPriceScaled).toBe("8400");

        // non overridden position keeps the original mark value
        const uclBefore = positionById(positions, "mkt-ucl-real-1");
        const uclAfter = positionById(outPositions, "mkt-ucl-real-1");
        expect(uclAfter.markPriceScaled).toBe("2400");
        expect(uclAfter.markPriceScaled).toBe(uclBefore.markPriceScaled);

        // non overridden match (no override at tick 2) keeps original score
        // values in a fresh object, never the input's reference
        const matches2 = fixtureMatches();
        const outMatches2 = applyReplay(matches2, replayStateAt(2));
        const arsIn = matchById(matches2, "match-ars-che");
        const arsOut = matchById(outMatches2, "match-ars-che");
        expect(arsOut.score).toEqual(arsIn.score);
        expect(arsOut.score).not.toBe(arsIn.score);
        // liv-bri is the overridden one at tick 2
        expect(matchById(outMatches2, "match-liv-bri").score).toEqual({
            a: 2,
            b: 0,
            clockLabel: "55'",
            sourceLabel: "fixture",
            lastUpdatedTs: 1772899200000,
        });
    });

    test("applyReplay on an empty array returns an empty array", () => {
        const emptyPositions: Position[] = [];
        expect(applyReplay(emptyPositions, replayStateAt(6))).toEqual([]);
    });
});

describe("applyReplay: field level blast radius", () => {
    test("positions: only markPriceScaled changes, every other field is byte equal", () => {
        const positions = fixturePositions();
        const out = applyReplay(positions, replayStateAt(6));

        for (let i = 0; i < positions.length; i += 1) {
            expect(withoutMark(out[i])).toEqual(withoutMark(positions[i]));
        }

        // explicit override
        const p1Before = positionById(positions, "mkt-ars-che-1");
        const p1After = positionById(out, "mkt-ars-che-1");
        expect(p1After.markPriceScaled).toBe("8400");
        expect(p1After.markPriceScaled).not.toBe(p1Before.markPriceScaled);
        expect(p1After.entryPriceScaled).toBe("3400");
        expect(p1After.sizeCents).toBe(2500n);
        expect(p1After.side).toBe("YES");
        expect(p1After.matchId).toBe("match-ars-che");

        // explicit non override keeps the value and the object is still fresh
        const ucl = positionById(out, "mkt-ucl-real-1");
        expect(ucl.markPriceScaled).toBe("2400");
        expect(ucl).not.toBe(positionById(positions, "mkt-ucl-real-1"));
    });

    test("matches: only score changes, kickoffTs untouched, lastUpdatedTs preserved on override", () => {
        const matches = fixtureMatches();
        const out = applyReplay(matches, replayStateAt(6));

        const arsIn = matchById(matches, "match-ars-che");
        const arsOut = matchById(out, "match-ars-che");
        expect(arsOut).not.toBe(arsIn);
        expect(arsOut.kickoffTs).toBe(1772886600000);
        expect(arsOut.status).toBe("LIVE");
        expect(arsOut.teamA).toBe("Arsenal");
        expect(arsOut.teamB).toBe("Chelsea");
        expect(arsOut.competition).toBe("Premier League");
        expect(arsOut.score?.lastUpdatedTs).toBe(arsIn.score?.lastUpdatedTs);
        expect(arsOut.score?.sourceLabel).toBe("fixture");
        expect(arsOut.score).toEqual({
            a: 2,
            b: 1,
            clockLabel: "71'",
            sourceLabel: "fixture",
            lastUpdatedTs: 1772890800000,
        });

        for (let i = 0; i < matches.length; i += 1) {
            expect(withoutScore(out[i])).toEqual(withoutScore(matches[i]));
        }
    });

    test("a match with no score yet gets a fresh fixture score under an override", () => {
        const matches: Match[] = [
            {
                id: "match-ars-che",
                competition: "Premier League",
                teamA: "Arsenal",
                teamB: "Chelsea",
                kickoffTs: 1,
                status: "LIVE",
                score: null,
            },
            {
                id: "match-elsewhere",
                competition: "Premier League",
                teamA: "Other",
                teamB: "FC",
                kickoffTs: 2,
                status: "LIVE",
                score: null,
            },
        ];

        const out = applyReplay(matches, replayStateAt(6));

        expect(out[0].score).toEqual({
            a: 2,
            b: 1,
            clockLabel: "71'",
            sourceLabel: "fixture",
            lastUpdatedTs: 0,
        });
        // no override for this id: null score stays null
        expect(out[1].score).toBeNull();
        // inputs untouched
        expect(matches[0].score).toBeNull();
    });

    test("replayStateAt output shares no mutable state with REPLAY_EVENTS", () => {
        const state = replayStateAt(6);
        state.scores["match-ars-che"].a = 99;
        state.scores["match-ars-che"].clockLabel = "tampered";
        state.firedLabels[0].label = "tampered";

        const fresh = replayStateAt(6);
        expect(fresh.scores["match-ars-che"]).toEqual({ a: 2, b: 1, clockLabel: "71'" });
        expect(fresh.firedLabels[0].label).toBe("55' Chance Brighton");
        expect(REPLAY_EVENTS[2].score).toEqual({ a: 2, b: 1, clockLabel: "71'" });
        expect(REPLAY_EVENTS[2].label).toBe("71' GOAL Arsenal");
    });
});

describe("replay: PnL consequence of the scripted goal", () => {
    test("YES position mkt-ars-che-1 moves from +925 to +1250 cents at tick 6", () => {
        const before = positionById(
            applyReplay(fixturePositions(), replayStateAt(0)),
            "mkt-ars-che-1"
        );
        const after = positionById(
            applyReplay(fixturePositions(), replayStateAt(6)),
            "mkt-ars-che-1"
        );

        // fixture starting values pinned
        expect(before.entryPriceScaled).toBe("3400");
        expect(before.sizeCents).toBe(2500n);
        expect(before.markPriceScaled).toBe("7100");
        expect(after.markPriceScaled).toBe("8400");

        // hand computed: (7100 - 3400) * 2500 / 10000 = 925
        expect(pnlFor(before)).toBe(925n);
        expect((7100n - 3400n) * 2500n / 10000n).toBe(925n);
        // hand computed: (8400 - 3400) * 2500 / 10000 = 1250
        expect(pnlFor(after)).toBe(1250n);
        expect((8400n - 3400n) * 2500n / 10000n).toBe(1250n);
        // the goal is worth exactly 325 cents on this position
        expect(pnlFor(after) - pnlFor(before)).toBe(325n);
        // both results come from the money engine, all bigint
        expect(typeof pnlFor(before)).toBe("bigint");
        expect(typeof pnlFor(after)).toBe("bigint");
    });

    test("NO position mkt-ars-che-2 loss deepens from -400 to -1300 cents at tick 6", () => {
        const before = positionById(
            applyReplay(fixturePositions(), replayStateAt(0)),
            "mkt-ars-che-2"
        );
        const after = positionById(
            applyReplay(fixturePositions(), replayStateAt(6)),
            "mkt-ars-che-2"
        );

        expect(before.entryPriceScaled).toBe("6200");
        expect(before.sizeCents).toBe(5000n);
        expect(before.side).toBe("NO");
        expect(before.markPriceScaled).toBe("5400");
        expect(after.markPriceScaled).toBe("3600");

        // hand computed: (5400 - 6200) * 5000 / 10000 = -400
        expect(pnlFor(before)).toBe(-400n);
        expect((5400n - 6200n) * 5000n / 10000n).toBe(-400n);
        // hand computed: (3600 - 6200) * 5000 / 10000 = -1300
        expect(pnlFor(after)).toBe(-1300n);
        expect((3600n - 6200n) * 5000n / 10000n).toBe(-1300n);
        // the goal costs this NO holder exactly 900 cents
        expect(pnlFor(after) - pnlFor(before)).toBe(-900n);
    });
});

describe("replay: timeline invariants", () => {
    test("REPLAY_TICK_COUNT is 10 and every event tick is within 1 to 10", () => {
        expect(REPLAY_TICK_COUNT).toBe(10);
        expect(REPLAY_EVENTS).toHaveLength(4);
        for (const event of REPLAY_EVENTS) {
            expect(Number.isInteger(event.tick)).toBe(true);
            expect(event.tick).toBeGreaterThanOrEqual(1);
            expect(event.tick).toBeLessThanOrEqual(REPLAY_TICK_COUNT);
        }
    });

    test("event ticks are strictly increasing so the fold order is deterministic", () => {
        for (let i = 1; i < REPLAY_EVENTS.length; i += 1) {
            expect(REPLAY_EVENTS[i].tick).toBeGreaterThan(REPLAY_EVENTS[i - 1].tick);
        }
        expect(REPLAY_EVENTS.map((event) => event.tick)).toEqual([2, 4, 6, 8]);
    });
});
