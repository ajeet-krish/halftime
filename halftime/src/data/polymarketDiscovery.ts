/**
 * US-readable Polymarket Gamma discovery adapter for Halftime.
 *
 * Fetches active soccer markets through /api/polymarket (with edge caching)
 * and maps them into CatalogMarket entries with specific event deep links.
 * Falls back cleanly to the bundled fixture discovery catalog on any error.
 */

import type { CatalogMarket } from "../domain/discovery";
import { normalizeTeamName } from "./espnStatsClient";
import type { Match } from "./source";

export interface PolymarketMarketRaw {
    id?: string;
    question?: string;
    slug?: string;
    outcomePrices?: string | string[];
}

export interface PolymarketEventRaw {
    id?: string;
    slug?: string;
    title?: string;
    active?: boolean;
    closed?: boolean;
    markets?: PolymarketMarketRaw[];
}

/**
 * Converts a decimal probability in [0, 1] such as "0.47" or 0.5 into a scaled
 * integer string where 10000 = $1.00, using string splitting and BigInt only.
 */
export function decimalProbToScaled(raw: string | number | undefined): string {
    if (raw === undefined) {
        return "0";
    }
    const str = (typeof raw === "number" ? String(raw) : raw).trim();
    if (!/^-?\d+(\.\d+)?$/.test(str)) {
        return "0";
    }
    if (str.startsWith("-")) {
        return "0";
    }
    const [wholePart = "0", fracPart = ""] = str.split(".");
    const paddedFrac = (fracPart + "0000").slice(0, 4);
    const scaled = BigInt(wholePart) * 10000n + BigInt(paddedFrac);
    if (scaled < 0n) {
        return "0";
    }
    if (scaled > 10000n) {
        return "10000";
    }
    return scaled.toString();
}

function parseFirstOutcomePrice(raw: string | string[] | undefined): string {
    if (Array.isArray(raw)) {
        return decimalProbToScaled(raw[0]);
    }
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed.startsWith("[")) {
            try {
                const parsed = JSON.parse(trimmed) as unknown;
                if (Array.isArray(parsed) && parsed.length > 0) {
                    const first = parsed[0];
                    if (typeof first === "string" || typeof first === "number") {
                        return decimalProbToScaled(first);
                    }
                }
            } catch {
                return "0";
            }
        }
        return decimalProbToScaled(trimmed);
    }
    return "0";
}

function findTeamsInTitle(title: string, matches: Match[]): { matchId: string | null; teams: string[] } {
    const normTitle = normalizeTeamName(title);
    const foundTeams = new Set<string>();
    let matchedId: string | null = null;

    for (const match of matches) {
        const normA = normalizeTeamName(match.teamA);
        const normB = normalizeTeamName(match.teamB);
        const hasA = normA.length > 0 && normTitle.includes(normA);
        const hasB = normB.length > 0 && normTitle.includes(normB);
        if (hasA) foundTeams.add(match.teamA);
        if (hasB) foundTeams.add(match.teamB);
        if (hasA && hasB && matchedId === null) {
            matchedId = match.id;
        }
    }

    return { matchId: matchedId, teams: Array.from(foundTeams) };
}

/** Maps Polymarket Gamma events into Halftime CatalogMarket entries. */
export function mapPolymarketEventsToCatalog(
    events: PolymarketEventRaw[],
    matches: Match[],
): CatalogMarket[] {
    const catalog: CatalogMarket[] = [];

    for (const event of events) {
        if (event.closed === true || event.active === false) {
            continue;
        }
        const markets = event.markets ?? [];
        const primary = markets[0];
        if (!primary) {
            continue;
        }
        const marketId = primary.id ?? event.id;
        const question = primary.question ?? event.title;
        if (!marketId || !question) {
            continue;
        }
        const titleForMatch = event.title ? `${event.title} ${question}` : question;
        const { matchId, teams } = findTeamsInTitle(titleForMatch, matches);
        const marketType: CatalogMarket["marketType"] =
            matchId !== null ? "MATCH_RESULT" : "FUTURES";
        const url = event.slug
            ? `https://polymarket.com/event/${event.slug}`
            : "https://polymarket.com/soccer";

        catalog.push({
            marketId: `poly-${marketId}`,
            question,
            marketType,
            matchId,
            tournamentId: null,
            teams,
            entryPriceScaled: parseFirstOutcomePrice(primary.outcomePrices),
            venue: "Polymarket",
            url,
        });
    }

    return catalog;
}

/**
 * Loads live soccer discovery markets from Polymarket Gamma via /api/polymarket,
 * merging them ahead of fallbackCatalog. Falls back to fallbackCatalog on error
 * or empty results.
 */
export async function loadDiscoveryCatalogWithFallback(
    matches: Match[],
    fallbackCatalog: CatalogMarket[],
    proxyBaseUrl = "/api/polymarket",
    signal?: AbortSignal,
): Promise<{ catalog: CatalogMarket[]; isLive: boolean }> {
    try {
        const search = new URLSearchParams({
            path: "/events",
            active: "true",
            closed: "false",
            tag_slug: "soccer",
            limit: "25",
        });
        const response = await fetch(`${proxyBaseUrl}?${search.toString()}`, { signal });
        if (!response.ok) {
            return { catalog: fallbackCatalog, isLive: false };
        }
        const payload = (await response.json()) as unknown;
        const events = Array.isArray(payload)
            ? (payload as PolymarketEventRaw[])
            : ((payload as { events?: PolymarketEventRaw[]; data?: PolymarketEventRaw[] }).events ??
              (payload as { data?: PolymarketEventRaw[] }).data ??
              []);
        const liveCatalog = mapPolymarketEventsToCatalog(events, matches);
        if (liveCatalog.length === 0) {
            return { catalog: fallbackCatalog, isLive: false };
        }

        const seen = new Set(liveCatalog.map((m) => m.marketId));
        const merged = [
            ...liveCatalog,
            ...fallbackCatalog.filter((m) => !seen.has(m.marketId)),
        ];
        return { catalog: merged, isLive: true };
    } catch {
        return { catalog: fallbackCatalog, isLive: false };
    }
}
