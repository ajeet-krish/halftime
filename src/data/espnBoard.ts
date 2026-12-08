/**
 * Today's Live Soccer Board data loader.
 *
 * Fetches today's ESPN soccer scoreboards across top leagues and pairs them
 * with active Polymarket Gamma soccer markets and direct event deep links.
 * Pure BigInt integer scaling; zero floating point in price paths.
 */

import type { CatalogMarket } from "../domain/discovery";
import { normalizeTeamName } from "./espnStatsClient";
import {
    mapPolymarketEventsToCatalog,
    type PolymarketEventRaw,
} from "./polymarketDiscovery";
import type { Match } from "./source";

const ESPN_SOCCER_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";

export const BOARD_LEAGUES: ReadonlyArray<{ slug: string; label: string }> = [
    { slug: "eng.1", label: "Premier League" },
    { slug: "uefa.champions", label: "Champions League" },
    { slug: "esp.1", label: "La Liga" },
    { slug: "ita.1", label: "Serie A" },
    { slug: "ger.1", label: "Bundesliga" },
];

export interface EspnBoardCompetitorRaw {
    homeAway?: string;
    score?: string;
    team?: {
        displayName?: string;
        shortDisplayName?: string;
        name?: string;
    };
}

export interface EspnBoardEventRaw {
    id?: string;
    date?: string;
    status?: {
        displayClock?: string;
        type?: {
            state?: string;
            shortDetail?: string;
        };
    };
    competitions?: Array<{
        competitors?: EspnBoardCompetitorRaw[];
    }>;
}

export interface LiveSoccerFixture {
    match: Match;
    markets: CatalogMarket[];
}

function mapEspnState(state: string | undefined): Match["status"] {
    if (state === "in") return "LIVE";
    if (state === "post") return "FINISHED";
    return "SCHEDULED";
}

function parseIntScore(raw: string | undefined): number {
    if (!raw) return 0;
    const digits = raw.trim().match(/^\d+/)?.[0];
    return digits ? Number.parseInt(digits, 10) : 0;
}

/** Maps an ESPN scoreboard event into Halftime's Match contract. */
export function mapEspnScoreboardEventToMatch(
    event: EspnBoardEventRaw,
    leagueLabel: string,
): Match | null {
    const id = event.id?.trim();
    const competitors = event.competitions?.[0]?.competitors ?? [];
    if (!id || competitors.length < 2) {
        return null;
    }

    const home = competitors.find((c) => c.homeAway === "home") ?? competitors[0];
    const away = competitors.find((c) => c.homeAway === "away") ?? competitors[1];
    const teamA =
        home?.team?.shortDisplayName ?? home?.team?.displayName ?? home?.team?.name;
    const teamB =
        away?.team?.shortDisplayName ?? away?.team?.displayName ?? away?.team?.name;
    if (!teamA || !teamB) {
        return null;
    }

    const parsedDate = event.date ? Date.parse(event.date) : Number.NaN;
    const kickoffTs = Number.isFinite(parsedDate) ? parsedDate : Date.now();
    const status = mapEspnState(event.status?.type?.state);
    const clockLabel =
        event.status?.displayClock ||
        event.status?.type?.shortDetail ||
        (status === "LIVE" ? "LIVE" : "FT");

    const score =
        status === "LIVE" || status === "FINISHED"
            ? {
                  a: parseIntScore(home?.score),
                  b: parseIntScore(away?.score),
                  clockLabel,
                  sourceLabel: "ESPN scoreboard",
                  lastUpdatedTs: Date.now(),
              }
            : null;

    return {
        id: `espn-${id}`,
        competition: leagueLabel,
        teamA,
        teamB,
        kickoffTs,
        status,
        score,
    };
}

function pairMarketsToMatch(
    match: Match,
    catalog: CatalogMarket[],
): CatalogMarket[] {
    const normA = normalizeTeamName(match.teamA);
    const normB = normalizeTeamName(match.teamB);
    return catalog.filter((market) => {
        if (market.matchId === match.id) {
            return true;
        }
        const q = normalizeTeamName(market.question);
        const teamsJoined = normalizeTeamName(market.teams.join(" "));
        const hay = `${q} ${teamsJoined}`;
        const hasA = normA.length > 0 && hay.includes(normA);
        const hasB = normB.length > 0 && hay.includes(normB);
        return (hasA && hasB) || hasA || hasB;
    });
}

/**
 * Fetches today's ESPN soccer matches across top leagues and pairs them with
 * live Polymarket Gamma soccer odds and direct event deep links.
 */
export async function fetchTodaysLiveSoccerBoard(
    leagues: ReadonlyArray<{ slug: string; label: string }> = BOARD_LEAGUES,
    proxyBaseUrl = "/api/polymarket",
    signal?: AbortSignal,
    dateKey?: string,
): Promise<{
    fixtures: LiveSoccerFixture[];
    espnOk: boolean;
    polymarketOk: boolean;
}> {
    const espnPromise = Promise.allSettled(
        leagues.map(async (league) => {
            const res = await fetch(
                `${ESPN_SOCCER_BASE}/${league.slug}/scoreboard${
                    dateKey ? `?dates=${dateKey.replace(/-/g, "")}` : ""
                }`,
                { signal },
            );
            if (!res.ok) {
                throw new Error(`ESPN HTTP ${res.status}`);
            }
            const payload = (await res.json()) as {
                events?: EspnBoardEventRaw[];
            };
            const mapped: Match[] = [];
            for (const ev of payload.events ?? []) {
                const m = mapEspnScoreboardEventToMatch(ev, league.label);
                if (m) mapped.push(m);
            }
            return mapped;
        }),
    );

    const polySearch = new URLSearchParams({
        path: "/events",
        active: "true",
        closed: "false",
        tag_slug: "soccer",
        limit: "40",
    });
    const polyPromise = fetch(`${proxyBaseUrl}?${polySearch.toString()}`, {
        signal,
    })
        .then(async (res) => {
            if (!res.ok) {
                throw new Error(`Polymarket HTTP ${res.status}`);
            }
            const payload = (await res.json()) as unknown;
            const events = Array.isArray(payload)
                ? (payload as PolymarketEventRaw[])
                : ((payload as { events?: PolymarketEventRaw[] }).events ??
                  (payload as { data?: PolymarketEventRaw[] }).data ??
                  []);
            return { ok: true, events };
        })
        .catch(() => ({ ok: false, events: [] as PolymarketEventRaw[] }));

    const [espnSettled, polyResult] = await Promise.all([
        espnPromise,
        polyPromise,
    ]);

    let espnOk = false;
    const matches: Match[] = [];
    for (const item of espnSettled) {
        if (item.status === "fulfilled") {
            espnOk = true;
            matches.push(...item.value);
        }
    }

    matches.sort((a, b) => {
        const rank = (s: Match["status"]) =>
            s === "LIVE" ? 0 : s === "SCHEDULED" ? 1 : 2;
        const diff = rank(a.status) - rank(b.status);
        return diff !== 0 ? diff : a.kickoffTs - b.kickoffTs;
    });

    const catalog = mapPolymarketEventsToCatalog(polyResult.events, matches);
    const fixtures: LiveSoccerFixture[] = matches.map((match) => ({
        match,
        markets: pairMarketsToMatch(match, catalog).slice(0, 3),
    }));

    return {
        fixtures,
        espnOk,
        polymarketOk: polyResult.ok,
    };
}
