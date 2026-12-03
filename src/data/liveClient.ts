/**
 * Live Jupiter Prediction API adapter for Halftime, with automatic fixture
 * fallback when the upstream API is geo-blocked (US/KR IPs) or unavailable.
 *
 * Money convention:
 *   - Jupiter Prediction API reports prices and sizes in micro-USD (1000000 = $1.00).
 *   - Halftime uses scaled integer strings (10000 = $1.00) and bigint integer cents.
 *   - All conversions use BigInt integer arithmetic only, never floats.
 */

import type { FixtureClient } from "./fixtureClient";
import type {
    Match,
    Position,
    PredictionSource,
    ProvenanceRecord,
    Side,
    SourceMode,
} from "./source";

const MICRO_PER_SCALED = 100n;
const MICRO_PER_CENT = 10000n;

/** Parses a micro-USD integer (or integer string) into bigint, truncating any decimal. */
function parseMicroInt(value: string | number | bigint | undefined | null): bigint {
    if (value === undefined || value === null) {
        return 0n;
    }
    if (typeof value === "bigint") {
        return value;
    }
    const raw = typeof value === "number" ? String(value) : value.trim();
    if (raw === "") {
        return 0n;
    }
    const intPart = raw.split(".")[0] ?? "0";
    if (!/^[+-]?\d+$/.test(intPart)) {
        return 0n;
    }
    return BigInt(intPart);
}

/** Converts Jupiter micro-USD (1000000 = $1.00) to scaled string (10000 = $1.00). */
export function microUsdToScaled(microUsd: string | number | bigint | undefined | null): string {
    return (parseMicroInt(microUsd) / MICRO_PER_SCALED).toString();
}

/** Converts Jupiter micro-USD (1000000 = $1.00) to integer cents (bigint). */
export function microUsdToCents(microUsd: string | number | bigint | undefined | null): bigint {
    return parseMicroInt(microUsd) / MICRO_PER_CENT;
}

export interface JupiterEventRaw {
    eventId?: string;
    id?: string;
    title?: string;
    subtitle?: string;
    beginAt?: number | string | null;
    status?: string;
    liveScore?: {
        homeScore?: number;
        awayScore?: number;
        clock?: string;
    } | null;
    metadata?: {
        title?: string;
        league?: string;
        homeTeam?: string;
        awayTeam?: string;
    };
}

export interface JupiterPositionRaw {
    pubkey?: string;
    marketId?: string;
    eventId?: string;
    isYes?: boolean;
    side?: string;
    sizeUsd?: string | number;
    costBasisUsd?: string | number;
    avgPrice?: string | number;
    markPrice?: string | number;
    provider?: string;
    marketQuestion?: string;
    title?: string;
}

function parseTeamsFromTitle(title: string): [string, string] {
    const parts = title.split(/\s+vs\.?\s+|\s+v\s+/i);
    if (parts.length >= 2 && parts[0] && parts[1]) {
        return [parts[0].trim(), parts[1].trim()];
    }
    return [title.slice(0, 18) || "Home", "Away"];
}

function mapEventStatus(raw: string | undefined): Match["status"] {
    const upper = (raw ?? "").toUpperCase();
    if (upper === "LIVE" || upper === "IN_PROGRESS") return "LIVE";
    if (upper === "FINISHED" || upper === "FINAL" || upper === "CLOSED") return "FINISHED";
    if (upper === "POSTPONED" || upper === "CANCELLED") return "POSTPONED";
    return "SCHEDULED";
}

export function mapJupiterEventToMatch(event: JupiterEventRaw): Match {
    const id = event.eventId ?? event.id ?? "unknown-event";
    const title = event.metadata?.title ?? event.title ?? id;
    const [parsedA, parsedB] = parseTeamsFromTitle(title);
    const teamA = event.metadata?.homeTeam ?? parsedA;
    const teamB = event.metadata?.awayTeam ?? parsedB;
    const kickoffRaw = event.beginAt;
    const kickoffTs =
        typeof kickoffRaw === "number"
            ? kickoffRaw < 1_000_000_000_000
                ? kickoffRaw * 1000
                : kickoffRaw
            : typeof kickoffRaw === "string" && /^\d+$/.test(kickoffRaw)
              ? Number(kickoffRaw) * (kickoffRaw.length <= 10 ? 1000 : 1)
              : Date.now();

    const status = mapEventStatus(event.status);
    const score =
        event.liveScore &&
        typeof event.liveScore.homeScore === "number" &&
        typeof event.liveScore.awayScore === "number"
            ? {
                  a: event.liveScore.homeScore,
                  b: event.liveScore.awayScore,
                  clockLabel: event.liveScore.clock ?? (status === "LIVE" ? "LIVE" : "FT"),
                  sourceLabel: "venue-provided",
                  lastUpdatedTs: Date.now(),
              }
            : null;

    return {
        id,
        competition: event.metadata?.league ?? event.subtitle ?? "Soccer",
        teamA,
        teamB,
        kickoffTs,
        status,
        score,
    };
}

export function mapJupiterPosition(pos: JupiterPositionRaw): Position {
    const side: Side =
        pos.isYes === false || pos.side?.toUpperCase() === "NO" ? "NO" : "YES";
    const sizeCents = microUsdToCents(pos.sizeUsd ?? pos.costBasisUsd);
    const entryPriceScaled = microUsdToScaled(pos.avgPrice);
    const markPriceScaled = microUsdToScaled(pos.markPrice ?? pos.avgPrice);
    const venue = pos.provider ?? "jupiter";

    return {
        marketId: pos.marketId ?? pos.pubkey ?? "unknown-market",
        matchId: pos.eventId ?? null,
        eventPubkey: pos.pubkey ?? pos.eventId ?? "unknown-pubkey",
        side,
        sizeCents,
        entryPriceScaled,
        markPriceScaled,
        venue,
        resolutionAuthority: `${venue} resolution`,
        criteriaText: pos.marketQuestion ?? pos.title ?? "Venue market resolution criteria",
        disputeSignal: null,
        marketQuestion: pos.marketQuestion ?? pos.title,
        marketType: pos.eventId ? "MATCH_RESULT" : "FUTURES",
    };
}

export class LivePredictionClient implements PredictionSource {
    readonly mode: SourceMode = "live";
    private readonly ownerPubkey: string | null;
    private readonly proxyBaseUrl: string;

    constructor(ownerPubkey: string | null, proxyBaseUrl = "/api/prediction") {
        this.ownerPubkey = ownerPubkey;
        this.proxyBaseUrl = proxyBaseUrl;
    }

    private async fetchPredictionJson<T>(
        path: string,
        params: Record<string, string> = {},
    ): Promise<T> {
        const search = new URLSearchParams({ path, ...params });
        const response = await fetch(`${this.proxyBaseUrl}?${search.toString()}`);
        if (!response.ok) {
            throw new Error(`Jupiter Prediction HTTP ${response.status}`);
        }
        return (await response.json()) as T;
    }

    async getMatches(): Promise<Match[]> {
        const payload = await this.fetchPredictionJson<{
            data?: JupiterEventRaw[];
            events?: JupiterEventRaw[];
        }>("/events", {
            category: "sports",
            tags: "soccer",
            includeMarkets: "true",
        });
        const list = payload.data ?? payload.events ?? [];
        return list.map(mapJupiterEventToMatch);
    }

    async getPositions(): Promise<Position[]> {
        if (!this.ownerPubkey) {
            return [];
        }
        const payload = await this.fetchPredictionJson<{
            data?: JupiterPositionRaw[];
            positions?: JupiterPositionRaw[];
        }>("/positions", {
            ownerPubkey: this.ownerPubkey,
        });
        const list = payload.data ?? payload.positions ?? [];
        return list.map(mapJupiterPosition);
    }
}

export interface SlateLoadResult {
    mode: SourceMode;
    label: string;
    matches: Match[];
    positions: Position[];
    provenance: ProvenanceRecord[];
    fallbackReason: string | null;
}

/**
 * Attempts to load live matches + wallet positions from Jupiter Prediction
 * when a wallet pubkey is active, falling back automatically to the fixture
 * client if Jupiter is geo-blocked (e.g. US IP) or returns an error.
 */
export async function loadLiveSlateWithFallback(
    ownerPubkey: string | null,
    fallback: FixtureClient,
): Promise<SlateLoadResult> {
    const [fixtureMatches, fixturePositions, provenance] = await Promise.all([
        fallback.getMatches(),
        fallback.getPositions(),
        fallback.getProvenance(),
    ]);

    if (!ownerPubkey) {
        return {
            mode: "fixture",
            label: fallback.getLabel(),
            matches: fixtureMatches,
            positions: fixturePositions,
            provenance,
            fallbackReason: null,
        };
    }

    const live = new LivePredictionClient(ownerPubkey);
    try {
        const [matches, positions] = await Promise.all([
            live.getMatches(),
            live.getPositions(),
        ]);
        if (matches.length === 0 && positions.length === 0) {
            return {
                mode: "fixture",
                label: fallback.getLabel(),
                matches: fixtureMatches,
                positions: fixturePositions,
                provenance,
                fallbackReason: "No open Jupiter positions for this wallet; showing fixture slate",
            };
        }
        return {
            mode: "live",
            label: "live: Jupiter Prediction + Helius devnet RPC",
            matches: matches.length > 0 ? matches : fixtureMatches,
            positions,
            provenance,
            fallbackReason: null,
        };
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return {
            mode: "fixture",
            label: fallback.getLabel(),
            matches: fixtureMatches,
            positions: fixturePositions,
            provenance,
            fallbackReason: reason,
        };
    }
}
