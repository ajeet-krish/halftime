/**
 * Deterministic fixture replay: a scripted timeline of match events that
 * advances clocks, replaces scores, and moves market marks so PnL recomputes
 * live on screen. Pure functions only; ticker timing lives in App.
 *
 * Ticks start at 1, tick 0 is the original fixture, and state after the last
 * tick holds. Marks are replaced as absolute scaled integer strings
 * (10000 = $1.00) relative to the fixture slate, never as deltas.
 */

import type { Match, Position, Score } from "../data/source";

/** A mark replacement for one market, as a scaled integer string (10000 = $1.00). */
export interface ReplayMarkUpdate {
    marketId: string;
    markPriceScaled: string;
}

export interface ReplayEvent {
    /** Tick index at which this event fires (ticks start at 1). */
    tick: number;
    /** Match the event belongs to, or null for slate-wide text. */
    matchId: string | null;
    /** Short display label, e.g. "71' Goal Arsenal" or "Injury: Liverpool forward". */
    label: string;
    /** Optional score replacement applied to matchId's match. */
    score?: { a: number; b: number; clockLabel: string };
    /** Mark replacements (scaled integer strings). */
    marks?: ReplayMarkUpdate[];
}

/** The full scripted timeline (deterministic; hold final state after last tick). */
export const REPLAY_EVENTS: ReplayEvent[] = [
    {
        tick: 2,
        matchId: "match-liv-bri",
        label: "55' Chance Brighton",
        score: { a: 2, b: 0, clockLabel: "55'" },
        marks: [{ marketId: "mkt-liv-bri-1", markPriceScaled: "8150" }],
    },
    {
        tick: 4,
        matchId: "match-mci-new",
        label: "14' City pressing",
        score: { a: 0, b: 0, clockLabel: "14'" },
        marks: [{ marketId: "mkt-mci-new-1", markPriceScaled: "5450" }],
    },
    {
        tick: 6,
        matchId: "match-ars-che",
        label: "71' GOAL Arsenal",
        score: { a: 2, b: 1, clockLabel: "71'" },
        marks: [
            { marketId: "mkt-ars-che-1", markPriceScaled: "8400" },
            { marketId: "mkt-ars-che-2", markPriceScaled: "3600" },
            { marketId: "mkt-ars-che-3", markPriceScaled: "4100" },
        ],
    },
    {
        tick: 8,
        matchId: "match-liv-bri",
        label: "63' Injury update, Brighton pushing",
        score: { a: 2, b: 0, clockLabel: "63'" },
        marks: [
            { marketId: "mkt-liv-bri-1", markPriceScaled: "7900" },
            { marketId: "mkt-liv-bri-2", markPriceScaled: "4200" },
        ],
    },
];

/** Total ticks in the replay (hold state after this). */
export const REPLAY_TICK_COUNT: number = 10;

export interface ReplayState {
    /** Latest clock/score per match id (only matches whose score changed). */
    scores: Record<string, { a: number; b: number; clockLabel: string }>;
    /** Latest mark per market id. */
    marks: Record<string, string>;
    /** Labels of all events fired up to and including this tick, in order. */
    firedLabels: { matchId: string | null; label: string; tick: number }[];
}

/**
 * Pure reducer: state after `tick` events (tick 0 = original fixture).
 * Later events overwrite earlier ones per key; the result never shares
 * mutable state with REPLAY_EVENTS.
 */
export function replayStateAt(tick: number): ReplayState {
    const scores: ReplayState["scores"] = {};
    const marks: ReplayState["marks"] = {};
    const firedLabels: ReplayState["firedLabels"] = [];
    for (const event of REPLAY_EVENTS) {
        if (event.tick > tick) {
            continue;
        }
        if (event.matchId !== null && event.score !== undefined) {
            scores[event.matchId] = { ...event.score };
        }
        if (event.marks !== undefined) {
            for (const update of event.marks) {
                marks[update.marketId] = update.markPriceScaled;
            }
        }
        firedLabels.push({ matchId: event.matchId, label: event.label, tick: event.tick });
    }
    return { scores, marks, firedLabels };
}

/**
 * Apply a replay state onto fixture arrays, returning COPIES (never mutates):
 * matches with score overrides (clockLabel included; lastUpdatedTs untouched),
 * positions with markPriceScaled overrides. Every returned item is a fresh
 * object, including items with no override; no nested score object is shared
 * with the input.
 */
export function applyReplay<T extends Match | Position>(items: T[], state: ReplayState): T[] {
    const updated: (Match | Position)[] = items.map((item): Match | Position => {
        const candidate: Match | Position = item;
        if ("marketId" in candidate) {
            const mark = state.marks[candidate.marketId] ?? candidate.markPriceScaled;
            return { ...candidate, markPriceScaled: mark };
        }
        const override = state.scores[candidate.id] ?? null;
        return { ...candidate, score: replayScore(candidate, override) };
    });
    return updated as T[];
}

/**
 * Builds the score for one match under an override, replacing a, b, and
 * clockLabel (the script keeps a and b at current values on clock-only
 * updates). When the match has no score yet, a fresh Score is built with
 * sourceLabel "fixture" and lastUpdatedTs 0, since the replay carries no
 * wall clock.
 */
function replayScore(
    match: Match,
    override: { a: number; b: number; clockLabel: string } | null
): Score | null {
    if (override === null) {
        return match.score === null ? null : { ...match.score };
    }
    if (match.score === null) {
        return {
            a: override.a,
            b: override.b,
            clockLabel: override.clockLabel,
            sourceLabel: "fixture",
            lastUpdatedTs: 0,
        };
    }
    return {
        ...match.score,
        a: override.a,
        b: override.b,
        clockLabel: override.clockLabel,
    };
}
