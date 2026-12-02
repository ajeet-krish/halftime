/**
 * Read-only stats adapter contract for the Match Story deep dive
 * (cumulative xG chart + team stats).
 *
 * Scaled-number convention (mirrors source.ts money scaling):
 *   - counts are plain numbers
 *   - rates and xG are decimal strings where 10000 = 1.0
 *   - no floats anywhere in stat paths
 *
 * Implementations: FixtureStatsClient (fixture-first, default for judging)
 * and a future live ESPN adapter.
 *
 * Phase 5g: MatchStats may carry optional pre-match season context and venue lines.
 */

import type { SourceMode } from "./source";

/** Team level match statistics. Counts are plain numbers; rates and xG are scaled strings where 10000 = 1.0. */
export interface TeamStats {
    /** Possession percentage, scaled: 10000 = 100%. */
    possessionScaled: string;
    shots: number;
    shotsOnTarget: number;
    corners: number;
    fouls: number;
    /** Total expected goals for the team, scaled: 10000 = 1.0 xG. */
    xgScaled: string;
}

/** Pre-match season context for one team. Counts are integers; xG is scaled (10000 = 1.0). */
export interface SeasonTeamStats {
    /** Last five results, oldest first, single letters: W, D, L (e.g. "WWDLL"). */
    formLast5: string;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    /** Season total xG scored, scaled: 10000 = 1.0. */
    xgForScaled: string;
    /** Season total xG conceded, scaled: 10000 = 1.0. */
    xgAgainstScaled: string;
    points: number;
}

/** Key venue prices for one match. All scaled integers where 10000 = 1.00 (implied decimal odds fraction, i.e. 5400 = 54% implied). */
export interface MatchLines {
    /** Three-way moneyline implied prices; may sum below 10000 when the venue holds margin. */
    moneyline: { home: string; draw: string; away: string };
    /** Goal total market: line label (e.g. "2.5") plus over/under implied prices. */
    total: { line: string; over: string; under: string };
}

/** One cumulative point on a team's xG timeline. */
export interface XgPoint {
    /** Match minute, 0 to 90 plus stoppage. */
    minute: number;
    /** Cumulative xG at that minute, scaled string where 10000 = 1.0. */
    valueScaled: string;
}

/** One event in the match story feed; see XgEvent.kind for which kinds reach the xG chart. */
export interface XgEvent {
    minute: number;
    /** Display label like "23'" or "45+2'". */
    minuteLabel: string;
    /** "A" = home/first team, "B" = away/second team; PERIOD events use "A" as neutral. */
    team: "A" | "B";
    /**
     * Event kind. The xG chart renders GOAL, CHANCE, and PERIOD exclusively;
     * SHOT, SAVE, YELLOW, RED, PENALTY, SUB, and INJURY feed the events
     * timeline only and never appear on the chart.
     */
    kind: "GOAL" | "CHANCE" | "PERIOD" | "SHOT" | "SAVE" | "YELLOW" | "RED" | "PENALTY" | "SUB" | "INJURY";
    /** Short caption, e.g. scorer name or "Half time". */
    label: string;
}

/** Full deep-dive stats for one match. */
export interface MatchStats {
    matchId: string;
    home: TeamStats;
    away: TeamStats;
    /** Cumulative step series keyed by team. */
    xgSeries: { A: XgPoint[]; B: XgPoint[] };
    events: XgEvent[];
    /** Pre-match season context per team; absent on legacy fixture rows. */
    season?: { home: SeasonTeamStats; away: SeasonTeamStats };
    /** Venue prices for the match; absent on legacy fixture rows. */
    lines?: MatchLines;
    /** Provenance label shown in the UI, e.g. "modeled xG, fixture data". */
    sourceLabel: string;
    /** epoch ms */
    lastUpdatedTs: number;
}

/** Read-only stats adapter; mirrors the PredictionSource pattern. */
export interface StatsSource {
    readonly mode: SourceMode;
    /** Returns null when no stats exist for the match. */
    getMatchStats(matchId: string): Promise<MatchStats | null>;
}

/**
 * Renders a scaled integer decimal string (10000 = 1.0) as a 2-decimal
 * decimal string, e.g. "12400" -> "1.24". Uses pure integer math with
 * BigInt division; never touches floating point.
 */
export function formatScaledXg(scaled: string): string {
    const value = BigInt(scaled);
    const isNegative = value < 0n;
    const magnitude = isNegative ? -value : value;
    const whole = magnitude / 10000n;
    const frac = (magnitude % 10000n) / 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    const sign = isNegative ? "-" : "";
    return `${sign}${whole.toString()}.${fracStr}`;
}
