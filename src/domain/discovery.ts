import type { Match, Position } from "../data/source";
import { tournamentLabel } from "./grouping";

/**
 * Why a catalog market was suggested, tied to what the fan already holds.
 * These are rules-based codes, not model output.
 */
export type RationaleCode = "HOLDS_MATCH" | "HOLDS_TEAM" | "HOLDS_TOURNAMENT";

/** A catalog entry a fan might be interested in (not currently held). */
export interface CatalogMarket {
    marketId: string;
    /** Venue's question wording. */
    question: string;
    marketType: "MATCH_RESULT" | "FUTURES" | "PROP";
    matchId: string | null;
    tournamentId: string | null;
    /** Team names for team-affinity matching (empty for futures). */
    teams: string[];
    /** Entry price scaled string, 10000 = $1.00. */
    entryPriceScaled: string;
    /** Venue name for display and deep-linking (e.g. "Polymarket", "Jupiter Prediction", "Kalshi"). */
    venue?: string;
    /** External venue URL for viewing the market. */
    url?: string;
}

export interface DiscoveryInput {
    matches: Match[];
    positions: Position[];
    catalog: CatalogMarket[];
    /** Cap on returned suggestions (spec: 3). */
    limit?: number;
}

export interface DiscoverySuggestion {
    market: CatalogMarket;
    rationaleCode: RationaleCode;
    /** Plain disclosure sentence shown to the fan, e.g. "Because you hold Arsenal vs Chelsea positions". */
    rationale: string;
}

const DEFAULT_LIMIT = 3;

const RATIONALE_PRIORITY: Record<RationaleCode, number> = {
    HOLDS_MATCH: 0,
    HOLDS_TEAM: 1,
    HOLDS_TOURNAMENT: 2,
};

/**
 * Assigns the first matching rationale for a catalog entry, or null when no
 * rule applies (the entry is then excluded: no cold suggestions). Rule order
 * is HOLDS_TOURNAMENT, HOLDS_MATCH, HOLDS_TEAM, first match wins.
 */
function assignRationale(
    market: CatalogMarket,
    heldMatchIds: ReadonlySet<string>,
    heldTournamentIds: ReadonlySet<string>,
    heldTeamNames: ReadonlySet<string>,
    matchById: ReadonlyMap<string, Match>
): { code: RationaleCode; rationale: string } | null {
    const tournamentId = market.tournamentId;
    if (tournamentId !== null && heldTournamentIds.has(tournamentId)) {
        return {
            code: "HOLDS_TOURNAMENT",
            rationale: `Because you hold ${tournamentLabel(tournamentId)} futures`,
        };
    }

    const matchId = market.matchId;
    if (matchId !== null && heldMatchIds.has(matchId)) {
        const match = matchById.get(matchId);
        const matchup =
            match === undefined ? "this match" : `${match.teamA} vs ${match.teamB}`;
        return {
            code: "HOLDS_MATCH",
            rationale: `Because you hold positions on ${matchup}`,
        };
    }

    for (const team of market.teams) {
        if (heldTeamNames.has(team)) {
            return {
                code: "HOLDS_TEAM",
                rationale: `Because you hold positions on a match involving ${team}`,
            };
        }
    }

    return null;
}

/**
 * Suggests catalog markets connected to what the fan holds.
 *
 * The UI discloses the ranking order and the no-cold-suggestion rule only;
 * the held-entry exclusion and the suggestion cap are deterministic
 * implementation details that the tooltip does not claim to state. The link
 * text itself comes from the UI layer, so this function is the single source
 * of truth for the behavior:
 *
 * 1. Catalog entries whose marketId matches a held position are excluded.
 * 2. Each remaining entry gets the first matching rationale: HOLDS_TOURNAMENT
 *    (a held FUTURES position shares the entry's tournamentId), HOLDS_MATCH
 *    (a held position references the entry's matchId), or HOLDS_TEAM (the
 *    entry's teams intersect the teams of matches the fan holds positions
 *    on). Entries with no matching rationale are excluded, so every shown
 *    suggestion is connected to a holding.
 * 3. Results are ranked by rationale priority (HOLDS_MATCH, HOLDS_TEAM,
 *    HOLDS_TOURNAMENT) then marketId ascending, and capped at limit
 *    (default 3).
 *
 * Pure: inputs are never mutated and output order is deterministic.
 */
export function suggestMarkets(input: DiscoveryInput): DiscoverySuggestion[] {
    const matchById = new Map<string, Match>();
    for (const match of input.matches) {
        matchById.set(match.id, match);
    }

    const heldMarketIds = new Set<string>();
    const heldMatchIds = new Set<string>();
    const heldTournamentIds = new Set<string>();
    const heldTeamNames = new Set<string>();

    for (const position of input.positions) {
        heldMarketIds.add(position.marketId);
        if (position.marketType === "FUTURES") {
            const tournamentId = position.tournamentId;
            if (typeof tournamentId === "string" && tournamentId !== "") {
                heldTournamentIds.add(tournamentId);
            }
        }
        if (position.matchId !== null) {
            heldMatchIds.add(position.matchId);
            const match = matchById.get(position.matchId);
            if (match !== undefined) {
                heldTeamNames.add(match.teamA);
                heldTeamNames.add(match.teamB);
            }
        }
    }

    const suggestions: DiscoverySuggestion[] = [];
    for (const market of input.catalog) {
        if (heldMarketIds.has(market.marketId)) {
            continue;
        }
        const assigned = assignRationale(
            market,
            heldMatchIds,
            heldTournamentIds,
            heldTeamNames,
            matchById
        );
        if (assigned === null) {
            continue;
        }
        suggestions.push({
            market,
            rationaleCode: assigned.code,
            rationale: assigned.rationale,
        });
    }

    suggestions.sort((a, b) => {
        const priority =
            RATIONALE_PRIORITY[a.rationaleCode] - RATIONALE_PRIORITY[b.rationaleCode];
        if (priority !== 0) {
            return priority;
        }
        if (a.market.marketId < b.market.marketId) {
            return -1;
        }
        if (a.market.marketId > b.market.marketId) {
            return 1;
        }
        return 0;
    });

    const limit = input.limit ?? DEFAULT_LIMIT;
    return suggestions.slice(0, Math.max(0, limit));
}
