import type { Match, Position } from "../data/source";

/**
 * All positions mapped to a single match, in input order.
 */
export interface MatchGroup {
    match: Match;
    positions: Position[];
}

/**
 * A tournament bucket for FUTURES positions that map to no single match.
 */
export interface TournamentGroup {
    tournamentId: string;
    label: string;
    positions: Position[];
}

/**
 * Result of grouping: matches that hold at least one position (ordered by
 * kickoffTs ascending), tournament buckets for FUTURES positions (ordered
 * by tournamentId ascending), plus every position that could not be mapped.
 */
export interface GroupingResult {
    groups: MatchGroup[];
    tournamentGroups: TournamentGroup[];
    unmatched: Position[];
}

const TOURNAMENT_LABELS: Record<string, string> = {
    ucl: "Champions League",
    epl: "Premier League",
    golden_boot: "Golden Boot",
};

/**
 * Human-readable tournament name for rationale text and bucket labels.
 *
 * The id is split on "-" and only the head segment is matched against the
 * label map, so season suffixes resolve to their base tournament: "ucl" and
 * "ucl-2027" both map to "Champions League", "epl" maps to "Premier League",
 * and "golden_boot" (no hyphen, whole id is the head) maps to "Golden Boot".
 * An id whose head segment is unknown passes through unchanged in full.
 */
export function tournamentLabel(id: string): string {
    const head = id.split("-")[0];
    const known = TOURNAMENT_LABELS[head];
    return known !== undefined ? known : id;
}

/**
 * Buckets positions under their matches and tournaments for the match rail.
 *
 * Precedence: the FUTURES check runs before match bucketing, so a position
 * with marketType "FUTURES" and a non-empty tournamentId goes to its
 * tournament bucket even when it carries a matchId. A FUTURES position with
 * a missing or empty tournamentId is unmatched. Every other position keeps
 * the match rules: matchId null, or a matchId not present in the matches
 * list, is unmatched; otherwise the position joins that match's group.
 *
 * Groups are emitted only for matches that received at least one position,
 * sorted by kickoffTs ascending; tournament buckets are sorted by
 * tournamentId ascending. Positions inside a bucket and inside unmatched
 * keep their input order. Every input position appears exactly once across
 * groups, tournamentGroups, and unmatched, and no input is mutated.
 */
export function groupPositions(matches: Match[], positions: Position[]): GroupingResult {
    const matchById = new Map<string, Match>();
    for (const match of matches) {
        matchById.set(match.id, match);
    }

    const groupByMatchId = new Map<string, MatchGroup>();
    const groupByTournamentId = new Map<string, TournamentGroup>();
    const unmatched: Position[] = [];

    for (const position of positions) {
        if (position.marketType === "FUTURES") {
            const tournamentId = position.tournamentId;
            if (typeof tournamentId === "string" && tournamentId !== "") {
                let bucket = groupByTournamentId.get(tournamentId);
                if (bucket === undefined) {
                    bucket = {
                        tournamentId,
                        label: tournamentLabel(tournamentId),
                        positions: [],
                    };
                    groupByTournamentId.set(tournamentId, bucket);
                }
                bucket.positions.push(position);
            } else {
                unmatched.push(position);
            }
            continue;
        }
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

    const tournamentGroups = Array.from(groupByTournamentId.values());
    tournamentGroups.sort((a, b) => {
        if (a.tournamentId < b.tournamentId) {
            return -1;
        }
        if (a.tournamentId > b.tournamentId) {
            return 1;
        }
        return 0;
    });

    return { groups, tournamentGroups, unmatched };
}

/**
 * Counts the match groups, the tournament buckets, the total number of
 * positions (in groups plus tournamentGroups plus unmatched), and the
 * unmatched positions only.
 */
export function groupingSummary(result: GroupingResult): {
    matchCount: number;
    tournamentCount: number;
    positionCount: number;
    unmatchedCount: number;
} {
    let positionCount = 0;
    for (const group of result.groups) {
        positionCount += group.positions.length;
    }
    for (const tournament of result.tournamentGroups) {
        positionCount += tournament.positions.length;
    }
    positionCount += result.unmatched.length;

    return {
        matchCount: result.groups.length,
        tournamentCount: result.tournamentGroups.length,
        positionCount,
        unmatchedCount: result.unmatched.length,
    };
}
