/**
 * Live ESPN hidden JSON stats adapter for Halftime.
 *
 * Fetches scoreboard and match summary from site.api.espn.com for LIVE
 * matches only, falling back to FixtureStatsClient for non-live matches or
 * on any upstream failure. Never fabricates live xG.
 *
 * Scaled-number convention (mirrors statsSource.ts):
 *   - counts are plain integers
 *   - possession and rates are scaled integer strings (10000 = 100%)
 *   - zero floating point arithmetic
 */

import type { Match, SourceMode } from "./source";
import type {
    MatchStats,
    SeasonTeamStats,
    StatsSource,
    TeamStats,
    XgEvent,
} from "./statsSource";

const ESPN_SOCCER_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const DEFAULT_LEAGUES = ["eng.1", "uefa.champions"];

export interface EspnCompetitorRaw {
    homeAway?: string;
    team?: {
        id?: string;
        displayName?: string;
        shortDisplayName?: string;
        name?: string;
    };
}

export interface EspnScoreboardEvent {
    id?: string;
    competitions?: Array<{
        competitors?: EspnCompetitorRaw[];
    }>;
}

export interface EspnStatisticItem {
    name?: string;
    displayValue?: string;
}

export interface EspnBoxscoreTeam {
    homeAway?: string;
    team?: { id?: string; displayName?: string };
    statistics?: EspnStatisticItem[];
}

export interface EspnKeyEventRaw {
    clock?: {
        value?: number;
        displayValue?: string;
    };
    type?: {
        text?: string;
    };
    team?: {
        id?: string;
    };
    text?: string;
    shortText?: string;
}

export interface EspnHeaderCompetitorRaw {
    homeAway?: string;
    record?: Array<{ summary?: string; type?: string }>;
    form?: string;
}

export interface EspnSummaryRaw {
    header?: {
        competitions?: Array<{
            competitors?: EspnHeaderCompetitorRaw[];
        }>;
    };
    boxscore?: {
        teams?: EspnBoxscoreTeam[];
    };
    keyEvents?: EspnKeyEventRaw[];
    details?: EspnKeyEventRaw[];
}

/**
 * Converts a percentage string such as "58%" or "58.5%" into a scaled integer
 * string where 10000 = 100%, using BigInt integer math only (no floats).
 */
export function percentStrToScaled(raw: string | undefined): string {
    if (!raw) {
        return "0";
    }
    const cleaned = raw.replace(/%/g, "").trim();
    if (!/^\d+(\.\d+)?$/.test(cleaned)) {
        return "0";
    }
    const [wholePart = "0", fracPart = ""] = cleaned.split(".");
    const paddedFrac = (fracPart + "00").slice(0, 2);
    const scaled = BigInt(wholePart) * 100n + BigInt(paddedFrac);
    return scaled.toString();
}

/** Normalizes a team name for substring matching across feeds. */
export function normalizeTeamName(name: string): string {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function namesMatch(a: string, b: string): boolean {
    const na = normalizeTeamName(a);
    const nb = normalizeTeamName(b);
    if (!na || !nb) {
        return false;
    }
    return na.includes(nb) || nb.includes(na);
}

/** Finds an ESPN scoreboard event matching both teamA and teamB. */
export function findMatchingEspnEvent(
    match: Match,
    events: EspnScoreboardEvent[],
): EspnScoreboardEvent | null {
    for (const event of events) {
        const competitors = event.competitions?.[0]?.competitors ?? [];
        const candidateNames = competitors.flatMap((c) => [
            c.team?.displayName ?? "",
            c.team?.shortDisplayName ?? "",
            c.team?.name ?? "",
        ]);
        const hasA = candidateNames.some((n) => namesMatch(match.teamA, n));
        const hasB = candidateNames.some((n) => namesMatch(match.teamB, n));
        if (hasA && hasB) {
            return event;
        }
    }
    return null;
}

function parseIntStat(stats: EspnStatisticItem[] | undefined, name: string): number {
    const found = stats?.find((s) => s.name === name)?.displayValue;
    if (!found) {
        return 0;
    }
    const digits = found.trim().match(/^\d+/)?.[0];
    return digits ? Number.parseInt(digits, 10) : 0;
}

function extractTeamStats(team: EspnBoxscoreTeam | undefined): TeamStats {
    const stats = team?.statistics;
    const possessionRaw = stats?.find((s) => s.name === "possessionPct")?.displayValue;
    return {
        possessionScaled: percentStrToScaled(possessionRaw),
        shots: parseIntStat(stats, "totalShots"),
        shotsOnTarget: parseIntStat(stats, "shotsOnTarget"),
        corners: parseIntStat(stats, "wonCorners"),
        fouls: parseIntStat(stats, "foulsCommitted"),
        xgScaled: "0",
    };
}

function mapEventKind(typeText: string | undefined): XgEvent["kind"] | null {
    const lower = (typeText ?? "").toLowerCase();
    if (lower.includes("save")) return "SAVE";
    if (lower.includes("shot")) return "SHOT";
    if (lower.includes("goal")) return "GOAL";
    if (lower.includes("yellow")) return "YELLOW";
    if (lower.includes("red")) return "RED";
    if (lower.includes("sub")) return "SUB";
    if (lower.includes("penalty")) return "PENALTY";
    if (lower.includes("injury")) return "INJURY";
    if (
        lower.includes("halftime") ||
        lower.includes("half time") ||
        lower.includes("full time") ||
        lower.includes("end ")
    ) {
        return "PERIOD";
    }
    return null;
}

function parseMinuteNumber(displayValue: string | undefined, value: number | undefined): number {
    if (displayValue) {
        const leading = displayValue.match(/^\d+/)?.[0];
        if (leading) {
            return Number.parseInt(leading, 10);
        }
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return Math.max(0, Math.trunc(value / 60));
    }
    return 0;
}

function parseSeasonTeam(comp: EspnHeaderCompetitorRaw | undefined): SeasonTeamStats | null {
    if (!comp) return null;
    const summaryText =
        comp.record?.find((r) => r.type === "total")?.summary ??
        comp.record?.[0]?.summary ??
        "";
    const match = /^(\d+)-(\d+)-(\d+)$/.exec(summaryText.trim());
    const cleanForm = (comp.form ?? "")
        .toUpperCase()
        .replace(/[^WDL]/g, "")
        .slice(-5);

    if (!match && cleanForm === "") {
        return null;
    }

    const wins = match ? Number.parseInt(match[1] ?? "0", 10) : 0;
    const draws = match ? Number.parseInt(match[2] ?? "0", 10) : 0;
    const losses = match ? Number.parseInt(match[3] ?? "0", 10) : 0;

    return {
        formLast5: cleanForm,
        played: wins + draws + losses,
        wins,
        draws,
        losses,
        goalsFor: 0,
        goalsAgainst: 0,
        xgForScaled: "0",
        xgAgainstScaled: "0",
        points: wins * 3 + draws,
    };
}

function extractSeasonFromHeader(
    summary: EspnSummaryRaw,
): { home: SeasonTeamStats; away: SeasonTeamStats } | undefined {
    const competitors = summary.header?.competitions?.[0]?.competitors;
    if (!competitors || competitors.length < 2) {
        return undefined;
    }
    const homeComp = competitors.find((c) => c.homeAway === "home") ?? competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === "away") ?? competitors[1];
    const home = parseSeasonTeam(homeComp);
    const away = parseSeasonTeam(awayComp);
    if (!home || !away) {
        return undefined;
    }
    return { home, away };
}

/** Maps an ESPN summary response into Halftime's MatchStats contract. */
export function mapEspnSummaryToMatchStats(
    matchId: string,
    summary: EspnSummaryRaw,
): MatchStats {
    const teams = summary.boxscore?.teams ?? [];
    const homeTeam = teams.find((t) => t.homeAway === "home") ?? teams[0];
    const awayTeam = teams.find((t) => t.homeAway === "away") ?? teams[1];
    const homeId = homeTeam?.team?.id;

    const rawEvents = summary.keyEvents ?? summary.details ?? [];
    const events: XgEvent[] = [];
    for (const item of rawEvents) {
        const kind = mapEventKind(item.type?.text);
        if (!kind) {
            continue;
        }
        const minuteLabel = item.clock?.displayValue ?? "0'";
        const minute = parseMinuteNumber(minuteLabel, item.clock?.value);
        const team: "A" | "B" =
            homeId !== undefined && item.team?.id !== undefined && item.team.id !== homeId
                ? "B"
                : "A";
        const label = item.shortText ?? item.text ?? item.type?.text ?? kind;
        events.push({
            minute,
            minuteLabel,
            team,
            kind,
            label,
        });
    }

    const season = extractSeasonFromHeader(summary);

    return {
        matchId,
        home: extractTeamStats(homeTeam),
        away: extractTeamStats(awayTeam),
        xgSeries: { A: [], B: [] },
        events,
        ...(season !== undefined ? { season } : {}),
        sourceLabel: "ESPN live stats (no live xG)",
        lastUpdatedTs: Date.now(),
    };
}

/**
 * Fetches live ESPN match summary stats for a single ESPN event ID.
 * Returns null on network or upstream error.
 */
export async function fetchEspnMatchSummary(
    espnEventId: string,
    matchId: string,
    signal?: AbortSignal,
): Promise<MatchStats | null> {
    try {
        const res = await fetch(
            `${ESPN_SOCCER_BASE}/all/summary?event=${encodeURIComponent(espnEventId)}`,
            { signal },
        );
        if (!res.ok) {
            return null;
        }
        const summary = (await res.json()) as EspnSummaryRaw;
        return mapEspnSummaryToMatchStats(matchId, summary);
    } catch {
        return null;
    }
}

/**
 * Fetches live ESPN match stats for LIVE matches only, falling back to the
 * provided StatsSource for non-live matches or on any upstream error.
 */
export async function fetchLiveStatsForMatches(
    matches: Match[],
    fallback: StatsSource,
    leagues: string[] = DEFAULT_LEAGUES,
    signal?: AbortSignal,
): Promise<Record<string, MatchStats | null>> {
    const results: Record<string, MatchStats | null> = {};
    const liveMatches = matches.filter((m) => m.status === "LIVE");

    let scoreboardEvents: EspnScoreboardEvent[] = [];
    if (liveMatches.length > 0) {
        const settled = await Promise.allSettled(
            leagues.map(async (league) => {
                const res = await fetch(`${ESPN_SOCCER_BASE}/${league}/scoreboard`, { signal });
                if (!res.ok) {
                    throw new Error(`ESPN scoreboard HTTP ${res.status}`);
                }
                const payload = (await res.json()) as { events?: EspnScoreboardEvent[] };
                return payload.events ?? [];
            }),
        );
        for (const item of settled) {
            if (item.status === "fulfilled") {
                scoreboardEvents = scoreboardEvents.concat(item.value);
            }
        }
    }

    await Promise.all(
        matches.map(async (match) => {
            if (match.status !== "LIVE" || scoreboardEvents.length === 0) {
                results[match.id] = await fallback.getMatchStats(match.id);
                return;
            }
            const matchedEvent = findMatchingEspnEvent(match, scoreboardEvents);
            if (!matchedEvent?.id) {
                results[match.id] = await fallback.getMatchStats(match.id);
                return;
            }
            try {
                const res = await fetch(
                    `${ESPN_SOCCER_BASE}/all/summary?event=${encodeURIComponent(matchedEvent.id)}`,
                    { signal },
                );
                if (!res.ok) {
                    throw new Error(`ESPN summary HTTP ${res.status}`);
                }
                const summary = (await res.json()) as EspnSummaryRaw;
                results[match.id] = mapEspnSummaryToMatchStats(match.id, summary);
            } catch {
                results[match.id] = await fallback.getMatchStats(match.id);
            }
        }),
    );

    return results;
}

/** StatsSource implementation backed by ESPN hidden JSON with fixture fallback. */
export class EspnStatsClient implements StatsSource {
    readonly mode: SourceMode = "live";
    private readonly matches: Match[];
    private readonly fallback: StatsSource;
    private readonly leagues: string[];

    constructor(
        matches: Match[],
        fallback: StatsSource,
        leagues: string[] = DEFAULT_LEAGUES,
    ) {
        this.matches = matches;
        this.fallback = fallback;
        this.leagues = leagues;
    }

    async getMatchStats(matchId: string): Promise<MatchStats | null> {
        const match = this.matches.find((m) => m.id === matchId);
        if (!match) {
            return this.fallback.getMatchStats(matchId);
        }
        const map = await fetchLiveStatsForMatches([match], this.fallback, this.leagues);
        return map[matchId] ?? null;
    }
}
