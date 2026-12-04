/**
 * Read-only Polymarket Data API adapter for importing a user's Polygon/EVM
 * positions into Halftime. Zero floating point in money/price math.
 */

import { normalizeTeamName } from "./espnStatsClient";
import { decimalProbToScaled } from "./polymarketDiscovery";
import type { Match, Position, Side } from "./source";

export interface PolymarketUserPositionRaw {
    conditionId?: string;
    asset?: string;
    title?: string;
    slug?: string;
    outcome?: string;
    currentValue?: string | number;
    initialValue?: string | number;
    avgPrice?: string | number;
    curPrice?: string | number;
}

/**
 * Converts a plain decimal dollar string or number (e.g. "25.05") into
 * integer cents (BigInt) using string splitting only. Zero floats.
 */
export function decimalDollarsToCents(raw: string | number | undefined): bigint {
    if (raw === undefined) {
        return 0n;
    }
    const str = (typeof raw === "number" ? String(raw) : raw).trim();
    if (!/^-?\d+(\.\d+)?$/.test(str)) {
        return 0n;
    }
    const negative = str.startsWith("-");
    const unsigned = negative ? str.slice(1) : str;
    const [wholePart = "0", fracPart = ""] = unsigned.split(".");
    const paddedFrac = (fracPart + "00").slice(0, 2);
    const cents = BigInt(wholePart) * 100n + BigInt(paddedFrac);
    return negative ? -cents : cents;
}

function matchIdFromTitle(title: string, matches: Match[]): string | null {
    const normTitle = normalizeTeamName(title);
    for (const match of matches) {
        const normA = normalizeTeamName(match.teamA);
        const normB = normalizeTeamName(match.teamB);
        if (
            normA.length > 0 &&
            normB.length > 0 &&
            normTitle.includes(normA) &&
            normTitle.includes(normB)
        ) {
            return match.id;
        }
    }
    return null;
}

/** Maps Polymarket Data API positions into Halftime Position rows. */
export function mapPolymarketUserPositions(
    raw: PolymarketUserPositionRaw[],
    matches: Match[],
): Position[] {
    return raw.map((item, idx) => {
        const title = item.title ?? `Polymarket position ${idx + 1}`;
        const side: Side =
            (item.outcome ?? "").trim().toUpperCase() === "NO" ? "NO" : "YES";
        const sizeCents = decimalDollarsToCents(
            item.currentValue ?? item.initialValue,
        );
        const entryPriceScaled = decimalProbToScaled(item.avgPrice);
        const markPriceScaled = decimalProbToScaled(
            item.curPrice ?? item.avgPrice,
        );
        const matchId = matchIdFromTitle(title, matches);

        return {
            marketId: `poly-${item.conditionId ?? item.asset ?? idx}`,
            matchId,
            eventPubkey: item.conditionId ?? item.asset ?? `poly-${idx}`,
            side,
            sizeCents: sizeCents > 0n ? sizeCents : 100n,
            entryPriceScaled: entryPriceScaled === "0" ? "5000" : entryPriceScaled,
            markPriceScaled: markPriceScaled === "0" ? "5000" : markPriceScaled,
            venue: "polymarket",
            resolutionAuthority: "Polymarket / UMA",
            criteriaText: title,
            disputeSignal: null,
            marketQuestion: title,
            marketType: matchId ? "MATCH_RESULT" : "FUTURES",
        };
    });
}

/** Fetches Polymarket positions for a 0x EVM address via /api/polymarket-positions. */
export async function fetchPolymarketUserPositions(
    evmAddress: string,
    matches: Match[],
    proxyBaseUrl = "/api/polymarket-positions",
): Promise<Position[]> {
    const trimmed = evmAddress.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
        throw new Error("Enter a valid 0x40-hex Polymarket/Polygon address");
    }
    const response = await fetch(
        `${proxyBaseUrl}?user=${encodeURIComponent(trimmed)}`,
    );
    if (!response.ok) {
        throw new Error(`Polymarket Data API HTTP ${response.status}`);
    }
    const payload = (await response.json()) as unknown;
    const rows = Array.isArray(payload)
        ? (payload as PolymarketUserPositionRaw[])
        : [];
    return mapPolymarketUserPositions(rows, matches);
}
