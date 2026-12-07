import { useEffect, useRef } from "react";

import type { Match, Position, ProvenanceRecord } from "../data/source";
import {
    parse_scaled,
    pnl_cents,
    format_cents_signed,
    exposure_cents,
    max_payout_cents,
} from "../domain/money";
import { VerifyCard } from "./VerifyCard";
import { CloseIcon } from "./Icons";

interface PositionDrawerProps {
    position: Position;
    match: Match | null;
    provenanceRecord: ProvenanceRecord | null;
    provenanceSignature: string | null;
    onClose: () => void;
}

/**
 * Renders a scaled integer decimal string (10000 = $1.00) as a dollar string
 * with two fractional digits, using bigint arithmetic only.
 */
function scaledToDollarString(s: string): string {
    const cents = parse_scaled(s) / 100n;
    return centsToDollarString(cents);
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
    return "match-pnl";
}

function teamsLine(match: Match): string {
    const base = `${match.teamA} vs ${match.teamB}`;
    if (!match.score) {
        return `${base}, ${match.competition}`;
    }
    const { a, b, clockLabel } = match.score;
    return `${match.teamA} ${a}-${b} ${match.teamB}, ${clockLabel}, ${match.competition}`;
}

function sentenceCase(value: string): string {
    const lowered = value.toLowerCase();
    return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

const nonBlank = (value: string | undefined): string | undefined =>
    value !== undefined && value.trim() !== "" ? value : undefined;

export function PositionDrawer({
    position,
    match,
    provenanceRecord,
    provenanceSignature,
    onClose,
}: PositionDrawerProps) {
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const triggerRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        triggerRef.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeRef.current?.focus();
        return () => {
            triggerRef.current?.focus();
        };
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
    const question = nonBlank(position.marketQuestion);
    const resolvesWhen = nonBlank(position.resolvesWhen);
    const marketType = nonBlank(position.marketType);
    const marketTypeLabel =
        marketType !== undefined
            ? sentenceCase(marketType.replace(/_/g, " "))
            : undefined;

    return (
        <div
            className="drawer-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                className="drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Position detail"
                onKeyDown={(event) => {
                    if (event.key !== "Tab") return;
                    const focusables = event.currentTarget.querySelectorAll<HTMLElement>(
                        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
                    );
                    if (focusables.length <= 1) {
                        event.preventDefault();
                        closeRef.current?.focus();
                    }
                }}
            >
                <div className="drawer-handle" aria-hidden="true" />
                <button
                    type="button"
                    className="drawer-close"
                    aria-label="Close"
                    ref={closeRef}
                    onClick={onClose}
                >
                    <CloseIcon width={16} height={16} />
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
                    <h3>What you are betting on</h3>
                    {question !== undefined && (
                        <div className="drawer-kv">
                            <span className="k">Question</span>
                            <span className="v">{question}</span>
                        </div>
                    )}
                    {marketTypeLabel !== undefined && (
                        <div className="drawer-kv">
                            <span className="k">Market type</span>
                            <span className="v">{marketTypeLabel}</span>
                        </div>
                    )}
                    {resolvesWhen !== undefined && (
                        <div className="drawer-kv">
                            <span className="k">Resolves</span>
                            <span className="v">{resolvesWhen}</span>
                        </div>
                    )}
                    <div className="drawer-kv">
                        <span className="k">Max payout</span>
                        <span className="v">
                            {centsToDollarString(max_payout_cents(position.sizeCents))}
                        </span>
                    </div>
                </section>

                <section className="drawer-section">
                    <h3>Side and size</h3>
                    <div className="drawer-kv">
                        <span className="k">Side</span>
                        <span className="v">{position.side}</span>
                    </div>
                    <div className="drawer-kv">
                        <span className="k">Size</span>
                        <span className="v">{centsToDollarString(position.sizeCents)}</span>
                    </div>
                    <div className="drawer-kv">
                        <span className="k">Entry price</span>
                        <span className="v">{scaledToDollarString(position.entryPriceScaled)}</span>
                    </div>
                    <div className="drawer-kv">
                        <span className="k">Mark price</span>
                        <span className="v">{scaledToDollarString(position.markPriceScaled)}</span>
                    </div>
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
                        ) : position.disputeSignal === false ? (
                            <span className="dispute-none">No dispute signal</span>
                        ) : (
                            <span className="dispute-none">Dispute status unknown</span>
                        )}
                    </p>
                </section>

                <VerifyCard record={provenanceRecord} signature={provenanceSignature} />

                <section className="drawer-section">
                    <h3>Criteria (quoted verbatim)</h3>
                    <blockquote className="criteria-quote">
                        {position.criteriaText}
                    </blockquote>
                </section>

                <p className="dispute-none">
                    Criteria quoted as provided by the venue. Halftime does not
                    interpret or restate market rules.
                </p>
            </div>
        </div>
    );
}

export default PositionDrawer;
