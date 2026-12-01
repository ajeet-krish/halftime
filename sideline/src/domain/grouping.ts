import type { Match, Position } from "../data/source";

/**
 * All positions mapped to a single match, in input order.
 */
export interface MatchGroup {
    match: Match;
    positions: Position[];
}

/**
 * Result of grouping: matches that hold at least one position (ordered by
 * kickoffTs ascending) plus every position that could not be mapped.
 */
export interface GroupingResult {
    groups: MatchGroup[];
    unmatched: Position[];
}

/**
 * Buckets positions under their matches for the match rail.
 *
 * A position is unmatched when matchId is null or the matchId is not present
 * in the matches list. Groups are emitted only for matches that received at
 * least one position, sorted by kickoffTs ascending; positions inside a group
 * and inside unmatched keep their input order. Every input position appears
 * exactly once across groups and unmatched, and no input is mutated.
 */
export function groupPositions(matches: Match[], positions: Position[]): GroupingResult {
    const matchById = new Map<string, Match>();
    for (const match of matches) {
        matchById.set(match.id, match);
    }

    const groupByMatchId = new Map<string, MatchGroup>();
    const unmatched: Position[] = [];

    for (const position of positions) {
        const match =
            position.matchId === null ? undefined : matchById.get(position.matchId);
        if (match === undefined) {
            unmatched.push(position);
            continue;
        }
        let group = groupByMatchId.get(match.id);
        if (group === undefined) {
            group = { match, positions: [] };
            groupByMatchId.set(match.id, group);
        }
        group.positions.push(position);
    }

    const groups = Array.from(groupByMatchId.values());
    groups.sort((a, b) => a.match.kickoffTs - b.match.kickoffTs);

    return { groups, unmatched };
}

/**
 * Counts the groups, the total number of positions (in groups plus
 * unmatched), and the unmatched positions only.
 */
export function groupingSummary(result: GroupingResult): {
    matchCount: number;
    positionCount: number;
    unmatchedCount: number;
} {
    let positionCount = 0;
    for (const group of result.groups) {
        positionCount += group.positions.length;
    }
    positionCount += result.unmatched.length;

    return {
        matchCount: result.groups.length,
        positionCount,
        unmatchedCount: result.unmatched.length,
    };
}
