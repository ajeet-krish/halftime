import { useEffect, useRef } from "react";

import type { Match, Position } from "../data/source";
import {
    parse_scaled,
    pnl_cents,
    format_cents_signed,
    exposure_cents,
} from "../domain/money";

interface PositionDrawerProps {
    position: Position;
    match: Match | null;
    onClose: () => void;
}

/**
 * Renders a scaled integer decimal string (10000 = $1.00) as a dollar string
 * with two fractional digits, using bigint arithmetic only.
 */
function scaledToDollarString(s: string): string {
    const v = BigInt(s);
    const neg = v < 0n;
    const abs = neg ? -v : v;
    const whole = abs / 100n;
    const frac = abs % 100n;
    const fracStr = frac < 10n ? `0${frac}` : `${frac}`;
    return `${neg ? "-" : ""}$${whole}.${fracStr}`;
}

/** Renders integer cents as "$X.XX" with no sign, bigint arithmetic only. */
function centsToDollarString(cents: bigint): string {
    const neg = cents < 0n;
    const abs = neg ? -cents : cents;
    const whole = abs / 100n;
    const frac = abs % 100n;
    const fracStr = frac < 10n ? `0${frac}` : `${frac}`;
    return `${neg ? "-" : ""}$${whole}.${fracStr}`;
}

function pnlClass(pnl: bigint): string {
    if (pnl > 0n) return "match-pnl pos";
    if (pnl < 0n) return "match-pnl neg";
    return "match-pnl neutral";
}

function teamsLine(match: Match): string {
    const base = `${match.teamA} vs ${match.teamB}`;
    if (!match.score) {
        return `${base}, ${match.competition}`;
    }
    const { a, b, clockLabel } = match.score;
    return `${match.teamA} ${a}-${b} ${match.teamB}, ${clockLabel}, ${match.competition}`;
}

export function PositionDrawer({ position, match, onClose }: PositionDrawerProps) {
    const closeRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        closeRef.current?.focus();
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [onClose]);

    const entry = parse_scaled(position.entryPriceScaled);
    const mark = parse_scaled(position.markPriceScaled);
    const pnl = pnl_cents(entry, mark, position.sizeCents);
    const exposure = exposure_cents(mark, position.sizeCents);

    return (
        <div
            className="drawer-backdrop"
            onClick={onClose}
            aria-hidden="true"
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    onClose();
                }
            }}
        >
            <div
                className="drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Position detail"
            >
                <button
                    type="button"
                    className="drawer-close"
                    aria-label="Close"
                    ref={closeRef}
                    onClick={onClose}
                >
                    ×
                </button>

                <h2>Position</h2>
                <p className="pos-sub">
                    <span className="authority-chip">{position.marketId}</span>
                </p>

                <p className="pos-sub">
                    {match
                        ? teamsLine(match)
                        : "Unmatched position"}
                </p>

                <section className="drawer-section">
                    <h3>Side and size</h3>
                    <dl className="drawer-kv">
                        <div>
                            <dt>Side</dt>
                            <dd>{position.side}</dd>
                        </div>
                        <div>
                            <dt>Size</dt>
                            <dd>{centsToDollarString(position.sizeCents)}</dd>
                        </div>
                        <div>
                            <dt>Entry price</dt>
                            <dd>{scaledToDollarString(position.entryPriceScaled)}</dd>
                        </div>
                        <div>
                            <dt>Mark price</dt>
                            <dd>{scaledToDollarString(position.markPriceScaled)}</dd>
                        </div>
                    </dl>
                </section>

                <section className="drawer-section">
                    <h3>Unrealized PnL</h3>
                    <p>
                        <span className={pnlClass(pnl)}>
                            {format_cents_signed(pnl)}
                        </span>
                    </p>
                    <p className="pos-sub">Exposure {centsToDollarString(exposure)}</p>
                </section>

                <section className="drawer-section">
                    <h3>Resolution</h3>
                    <p>
                        <span className="authority-chip">
                            {position.resolutionAuthority}
                        </span>
                    </p>
                    <p>
                        {position.disputeSignal === true ? (
                            <span className="dispute-badge">Dispute flagged</span>
                        ) : (
                            <span className="dispute-none">No dispute signal</span>
                        )}
                    </p>
                </section>

                <section className="drawer-section">
                    <h3>Criteria (quoted verbatim)</h3>
                    <blockquote className="criteria-quote">
                        {position.criteriaText}
                    </blockquote>
                </section>

                <p className="dispute-none">
                    Criteria quoted as provided by the venue. Sideline does not
                    interpret or restate market rules.
                </p>
            </div>
        </div>
    );
}

export default PositionDrawer;
