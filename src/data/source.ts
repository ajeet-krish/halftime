/**
 * Shared data contracts for Halftime, plus the adapter interface implemented
 * by the fixture client and the live Jupiter client.
 *
 * Money convention:
 *   - amounts are integer cents (bigint) or scaled integers (decimal strings
 *     where 10000 = $1.00); plain number is never used for money
 *   - JSON-facing fields are decimal strings, never floats
 *   - Position.sizeCents is bigint in memory and must be written as a decimal
 *     string at any JSON boundary
 *
 * Schema v2: Position carries optional enrichment fields (market question,
 * market type, tournament, resolution condition); legacy fixture rows without
 * them remain valid.
 */

export type Side = "YES" | "NO";

/** What kind of market a position is on. */
export type MarketType = "MATCH_RESULT" | "FUTURES" | "PROP";

export interface Score {
    a: number;
    b: number;
    /** e.g. "67'" or "P2 04:31" */
    clockLabel: string;
    /** e.g. "fixture" or "venue-provided" */
    sourceLabel: string;
    /** epoch ms */
    lastUpdatedTs: number;
}

export interface Match {
    id: string;
    /** e.g. "Premier League" */
    competition: string;
    teamA: string;
    teamB: string;
    /** epoch ms */
    kickoffTs: number;
    status: "SCHEDULED" | "LIVE" | "FINISHED" | "POSTPONED";
    score: Score | null;
}

export interface Position {
    marketId: string;
    /** null goes to the Unmatched bucket */
    matchId: string | null;
    /** Solana pubkey string */
    eventPubkey: string;
    side: Side;
    sizeCents: bigint;
    /** decimal string, 10000 = $1.00 */
    entryPriceScaled: string;
    /** decimal string, 10000 = $1.00 */
    markPriceScaled: string;
    /** e.g. "polymarket" or "kalshi" */
    venue: string;
    resolutionAuthority: string;
    /** quoted verbatim, never interpreted */
    criteriaText: string;
    disputeSignal: boolean | null;
    /** Plain-language question the market resolves (venue's own wording). */
    marketQuestion?: string;
    /** Market classification; absent on legacy fixture rows. */
    marketType?: MarketType;
    /** Tournament/competition key for FUTURES positions (e.g. "ucl-2027"). */
    tournamentId?: string | null;
    /** Human readable resolution condition (venue wording, never paraphrased elsewhere). */
    resolvesWhen?: string;
}

export interface ResolutionInfo {
    authority: string;
    criteriaText: string;
    disputed: boolean;
    sourceUrl: string | null;
}

export interface Suggestion {
    marketId: string;
    headline: string;
    /** machine code, e.g. "HOLDS_MATCH" */
    rationaleCode: string;
    targetMatchId: string | null;
}

export interface ProvenanceRecord {
    marketId: string;
    outcome: string;
    source: string;
    /** epoch ms */
    timestamp: number;
    priorHash: string;
}

export type SourceMode = "live" | "fixture";

/**
 * Adapter implemented by both the fixture client and the live Jupiter client.
 * getSuggestions is optional because discovery is cut from the MVP.
 */
export interface PredictionSource {
    readonly mode: SourceMode;
    getPositions(): Promise<Position[]>;
    getMatches(): Promise<Match[]>;
    getSuggestions?(ownerPubkey: string): Promise<Suggestion[]>;
}

const SCALED_PER_CENT = 100n;
const SCALED_PATTERN = /^[+-]?[0-9]+$/;

/**
 * Converts a scaled integer decimal string (10000 = $1.00) to integer cents
 * by dividing by 100 with truncation toward zero. Throws if the input is not
 * an integer decimal string.
 */
export function parseScaledToCents(scaled: string): bigint {
    if (!SCALED_PATTERN.test(scaled)) {
        throw new Error(
            `parseScaledToCents: expected an integer decimal string, got "${scaled}"`
        );
    }
    return BigInt(scaled) / SCALED_PER_CENT;
}

/**
 * Renders integer cents as "+$X.XX", "-$X.XX", or "$0.00" for zero.
 * Uses pure integer math with no floating point.
 */
export function formatCentsSigned(cents: bigint): string {
    const isNegative = cents < 0n;
    const magnitude = isNegative ? -cents : cents;
    const whole = magnitude / 100n;
    const frac = magnitude % 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    const sign = isNegative ? "-" : cents > 0n ? "+" : "";
    return `${sign}$${whole.toString()}.${fracStr}`;
}
