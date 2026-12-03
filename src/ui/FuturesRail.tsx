import type { GroupingResult } from "../domain/grouping";
import type { Position } from "../data/source";
import type { SlateExposure } from "../domain/exposure";
import { parse_scaled, pnl_cents, format_cents_signed } from "../domain/money";

interface FuturesRailProps {
    /** Grouped positions; only tournamentGroups are rendered here. */
    result: GroupingResult;
    /** Per bucket exposure at current marks, shown as a pill per tournament. */
    exposure?: SlateExposure;
    /** Opens the drawer for the selected position. */
    onSelectPosition: (position: Position) => void;
}

interface PositionRowProps {
    position: Position;
    onSelectPosition: (position: Position) => void;
}

/** Human readable market label: "mkt-ars-che-1" to "ars che 1". */
function shortMarketLabel(position: Position): string {
    return position.marketId.replace(/^mkt-/, "").replace(/-/g, " ");
}

/** Integer cents as "$X.XX" using bigint math only. */
function dollars(cents: bigint): string {
    const negative = cents < 0n;
    const magnitude = negative ? -cents : cents;
    const whole = magnitude / 100n;
    const frac = magnitude % 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    return `${negative ? "-" : ""}$${whole.toString()}.${fracStr}`;
}

/** Unrealized PnL for one position, in integer cents. */
function positionPnl(position: Position): bigint {
    return pnl_cents(
        parse_scaled(position.entryPriceScaled),
        parse_scaled(position.markPriceScaled),
        position.sizeCents,
    );
}

function PositionRow({ position, onSelectPosition }: PositionRowProps) {
    const pnl = positionPnl(position);
    const pnlClass = pnl > 0n ? "pos-pnl pos" : pnl < 0n ? "pos-pnl neg" : "pos-pnl";
    const sideClass = position.side === "YES" ? "pos-side yes" : "pos-side no";

    return (
        <button
            type="button"
            className="position-row"
            onClick={() => onSelectPosition(position)}
        >
            <span className={sideClass}>{position.side}</span>
            <span className="pos-market">
                {shortMarketLabel(position)}
                <br />
                <span className="pos-sub">{position.venue}</span>
            </span>
            <span className="pos-sub">{dollars(position.sizeCents)} size</span>
            <span className={pnlClass} key={pnl.toString()}>
                {format_cents_signed(pnl)}
            </span>
        </button>
    );
}

/**
 * Futures rail: one card for tournament markets that map to no single match.
 * Each tournament bucket gets a label row with its exposure pill, followed by
 * the bucket's position rows in input order. Renders nothing when there are
 * no tournament groups.
 */
export function FuturesRail({ result, exposure, onSelectPosition }: FuturesRailProps) {
    const { tournamentGroups } = result;

    if (tournamentGroups.length === 0) {
        return null;
    }

    return (
        <section className="match-card futures-card" aria-label="Futures positions">
            <div className="match-header">
                <span className="team-abbr">Futures</span>
                <span className="pos-sub">Tournament markets</span>
            </div>
            {tournamentGroups.map((group) => {
                const bucket =
                    exposure !== undefined
                        ? exposure.buckets.find((b) => b.key === group.tournamentId)
                        : undefined;

                return (
                    <div key={group.tournamentId}>
                        <div className="futures-group-label">
                            <span>{group.label}</span>
                            {bucket !== undefined && (
                                <span
                                    className="pos-sub"
                                    title="Money at risk on this tournament at current marks"
                                >
                                    {dollars(bucket.exposureCents)} exp
                                </span>
                            )}
                        </div>
                        {group.positions.map((position, index) => (
                            <PositionRow
                                key={`${position.marketId}:${index}`}
                                position={position}
                                onSelectPosition={onSelectPosition}
                            />
                        ))}
                    </div>
                );
            })}
        </section>
    );
}

export default FuturesRail;
