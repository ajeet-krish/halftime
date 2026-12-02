/**
 * Fixture replay adapter for the Match Story stats deep dive (cumulative xG
 * chart + team stats). Serves a captured stats fixture through the StatsSource
 * contract with zero network calls. This is the default demo mode for stats,
 * and it never fetches anything over the network.
 *
 * Scaled-number convention (mirrors statsSource.ts): counts are plain
 * numbers, rates and xG are decimal strings where 10000 = 1.0.
 */

import type { SourceMode } from "./source";
import type { MatchStats, StatsSource } from "./statsSource";

/**
 * In-memory shape of a stats fixture JSON file under halftime/fixtures/.
 * Field names mirror the JSON keys exactly so the file loads without a
 * mapping layer. All values are JSON-safe (strings and numbers, no bigint).
 */
export interface FixtureStatsData {
    /** fixture schema version, currently 1 */
    schema_version: number;
    /** badge text shown in the UI, e.g. "fixture data: modeled xG" */
    label: string;
    /** One stats row per match in the fixture slate. */
    stats: MatchStats[];
}

/**
 * Replay client backed by a FixtureStatsData object. Every getter returns
 * fresh arrays (and fresh nested objects) so callers cannot mutate the
 * fixture held by the client.
 */
export class FixtureStatsClient implements StatsSource {
    readonly mode: SourceMode = "fixture";

    private readonly data: FixtureStatsData;

    constructor(data: FixtureStatsData) {
        this.data = data;
    }

    /** Deep-ish copy of the stats row for the match, or null when absent. */
    async getMatchStats(matchId: string): Promise<MatchStats | null> {
        const found = this.data.stats.find((entry) => entry.matchId === matchId);
        if (!found) {
            return null;
        }
        return {
            ...found,
            home: { ...found.home },
            away: { ...found.away },
            xgSeries: {
                A: found.xgSeries.A.map((point) => ({ ...point })),
                B: found.xgSeries.B.map((point) => ({ ...point })),
            },
            events: found.events.map((event) => ({ ...event })),
            season:
                found.season !== undefined
                    ? {
                          home: { ...found.season.home },
                          away: { ...found.season.away },
                      }
                    : undefined,
            lines:
                found.lines !== undefined
                    ? {
                          moneyline: { ...found.lines.moneyline },
                          total: { ...found.lines.total },
                      }
                    : undefined,
        };
    }

    /** Fixture label for the UI "fixture data" badge. */
    getLabel(): string {
        return this.data.label;
    }
}

const STATS_FIXTURE_KEY_FRAGMENT = "stats-soccer-3matches";
const STATS_SCHEMA_VERSION = 1;

/**
 * Structural check for one stats row loaded from JSON. Returns a problem
 * description for the caller's error message, or null when the row passes.
 */
function describeEntryProblem(entry: unknown, index: number): string | null {
    if (typeof entry !== "object" || entry === null) {
        return `stats[${index}] must be an object`;
    }
    const row = entry as Record<string, unknown>;
    if (typeof row.matchId !== "string") {
        return `stats[${index}].matchId must be a string`;
    }
    if (typeof row.home !== "object" || row.home === null) {
        return `stats[${index}].home must be an object`;
    }
    if (typeof row.away !== "object" || row.away === null) {
        return `stats[${index}].away must be an object`;
    }
    if (typeof row.xgSeries !== "object" || row.xgSeries === null) {
        return `stats[${index}].xgSeries must be an object`;
    }
    const series = row.xgSeries as Record<string, unknown>;
    if (!Array.isArray(series.A)) {
        return `stats[${index}].xgSeries.A must be an array`;
    }
    if (!Array.isArray(series.B)) {
        return `stats[${index}].xgSeries.B must be an array`;
    }
    if (!Array.isArray(row.events)) {
        return `stats[${index}].events must be an array`;
    }
    return null;
}

/**
 * Loads the default stats fixture (stats-soccer-3matches) from
 * halftime/fixtures/ with Vite's eager import.meta.glob, so the stats ship
 * inside the bundle and the demo makes zero network calls. Throws a
 * descriptive error when no fixture key matches, or when the JSON is not
 * schema_version 1 with a string label and a stats array whose rows each
 * carry a string matchId, home and away objects, an xgSeries with A and B
 * arrays, and an events array.
 */
export async function loadDefaultFixtureStats(): Promise<FixtureStatsClient> {
    const modules: Record<string, unknown> = import.meta.glob("../../fixtures/*.json", {
        eager: true,
    });
    const entry = Object.entries(modules).find(([key]) =>
        key.includes(STATS_FIXTURE_KEY_FRAGMENT)
    );
    if (!entry) {
        throw new Error(
            `loadDefaultFixtureStats: no fixture file matching "${STATS_FIXTURE_KEY_FRAGMENT}" under halftime/fixtures/`
        );
    }
    const [fixtureKey, moduleValue] = entry;
    if (
        typeof moduleValue !== "object" ||
        moduleValue === null ||
        !("default" in moduleValue)
    ) {
        throw new Error(
            `loadDefaultFixtureStats: fixture "${fixtureKey}" has no JSON default export`
        );
    }
    const raw = moduleValue.default;
    if (typeof raw !== "object" || raw === null) {
        throw new Error(
            `loadDefaultFixtureStats: fixture "${fixtureKey}" must export an object`
        );
    }
    const data = raw as Record<string, unknown>;
    if (data.schema_version !== STATS_SCHEMA_VERSION) {
        throw new Error(
            `loadDefaultFixtureStats: fixture "${fixtureKey}" has schema_version ${String(data.schema_version)}, expected ${STATS_SCHEMA_VERSION}`
        );
    }
    if (typeof data.label !== "string") {
        throw new Error(
            `loadDefaultFixtureStats: fixture "${fixtureKey}" label must be a string`
        );
    }
    if (!Array.isArray(data.stats)) {
        throw new Error(
            `loadDefaultFixtureStats: fixture "${fixtureKey}" stats must be an array`
        );
    }
    const stats = data.stats as unknown[];
    for (let i = 0; i < stats.length; i++) {
        const problem = describeEntryProblem(stats[i], i);
        if (problem !== null) {
            throw new Error(
                `loadDefaultFixtureStats: fixture "${fixtureKey}" ${problem}`
            );
        }
    }
    return new FixtureStatsClient(data as unknown as FixtureStatsData);
}
