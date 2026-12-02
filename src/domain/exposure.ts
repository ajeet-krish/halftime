import type { Position } from "../data/source";
import type { GroupingResult } from "./grouping";
import { exposure_cents, parse_scaled } from "./money";

/**
 * Exposure aggregated for a single bucket (one match, one tournament, or the
 * unmatched sentinel bucket).
 */
export interface BucketExposure {
    /** match id, tournament id, or "unmatched" sentinel for the unmatched bucket. */
    key: string;
    label: string;
    exposureCents: bigint;
}

/**
 * Slate wide exposure over a GroupingResult.
 *
 * Invariant: totalCents === sum of buckets[i].exposureCents === yesCents +
 * noCents. Tests assert all three relations.
 */
export interface SlateExposure {
    totalCents: bigint;
    /** Per match bucket + one entry per tournament bucket + unmatched (only buckets with positions). */
    buckets: BucketExposure[];
    /** Sum of exposure on YES-side positions. */
    yesCents: bigint;
    /** Sum of exposure on NO-side positions. */
    noCents: bigint;
}

/**
 * Notional exposure of a single position: exposure_cents of its scaled mark
 * price and size in cents.
 */
function positionExposure(position: Position): bigint {
    return exposure_cents(parse_scaled(position.markPriceScaled), position.sizeCents);
}

/**
 * Sums position exposure for a bucket and folds each position into the YES
 * or NO running totals by side.
 */
function bucketExposure(
    key: string,
    label: string,
    positions: Position[],
    sides: { yesCents: bigint; noCents: bigint },
): BucketExposure {
    let exposureCents = 0n;
    for (const position of positions) {
        const cents = positionExposure(position);
        exposureCents += cents;
        if (position.side === "YES") {
            sides.yesCents += cents;
        } else {
            sides.noCents += cents;
        }
    }
    return { key, label, exposureCents };
}

/**
 * Computes slate wide exposure from a GroupingResult.
 *
 * Bucket order: match groups (input order), then tournament buckets (input
 * order), then the unmatched sentinel bucket when it holds at least one
 * position. Only buckets with at least one position appear. Each position's
 * exposure is exposure_cents(parse_scaled(markPriceScaled), sizeCents), so
 * money math stays in bigint integers only.
 *
 * Invariant: totalCents === sum of buckets[i].exposureCents === yesCents +
 * noCents. Pure: the input result and its positions are never mutated.
 *
 * @param result Grouped positions from groupPositions.
 * @returns Totals, per bucket exposure, and the YES/NO split.
 */
export function computeSlateExposure(result: GroupingResult): SlateExposure {
    const sides = { yesCents: 0n, noCents: 0n };
    const buckets: BucketExposure[] = [];

    for (const group of result.groups) {
        if (group.positions.length === 0) {
            continue;
        }
        buckets.push(
            bucketExposure(
                group.match.id,
                `${group.match.teamA} vs ${group.match.teamB}`,
                group.positions,
                sides,
            ),
        );
    }

    for (const tournament of result.tournamentGroups) {
        if (tournament.positions.length === 0) {
            continue;
        }
        buckets.push(
            bucketExposure(
                tournament.tournamentId,
                tournament.label,
                tournament.positions,
                sides,
            ),
        );
    }

    if (result.unmatched.length > 0) {
        buckets.push(bucketExposure("unmatched", "Unmatched", result.unmatched, sides));
    }

    let totalCents = 0n;
    for (const bucket of buckets) {
        totalCents += bucket.exposureCents;
    }

    return { totalCents, buckets, yesCents: sides.yesCents, noCents: sides.noCents };
}
