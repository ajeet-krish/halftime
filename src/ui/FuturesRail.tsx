import { useCallback, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { GroupingResult } from "../domain/grouping";
import type { Position } from "../data/source";
import type { SlateExposure } from "../domain/exposure";
import {
    parse_scaled,
    pnl_cents,
    format_cents_signed,
    exposure_cents,
    max_payout_cents,
} from "../domain/money";

interface FuturesRailProps {
    /** Grouped positions; only tournamentGroups are rendered here. */
    result: GroupingResult;
    /** Per bucket exposure at current marks, shown on each tournament window. */
    exposure?: SlateExposure;
    /** Opens the drawer for the selected position. */
    onSelectPosition: (position: Position) => void;
}

function shortMarketLabel(position: Position): string {
    return position.marketId.replace(/^mkt-/, "").replace(/-/g, " ");
}

function dollars(cents: bigint): string {
    const negative = cents < 0n;
    const magnitude = negative ? -cents : cents;
    const whole = magnitude / 100n;
    const frac = magnitude % 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    return `${negative ? "-" : ""}$${whole.toString()}.${fracStr}`;
}

function positionPnl(position: Position): bigint {
    return pnl_cents(
        parse_scaled(position.entryPriceScaled),
        parse_scaled(position.markPriceScaled),
        position.sizeCents,
    );
}

function groupPnl(positions: Position[]): bigint {
    let total = 0n;
    for (const position of positions) {
        total += positionPnl(position);
    }
    return total;
}

function yesNoScaled(position: Position): {
    yesScaled: bigint;
    noScaled: bigint;
    yesPct: bigint;
    yesCents: bigint;
    noCents: bigint;
    deltaPct: bigint;
} {
    const mark = parse_scaled(position.markPriceScaled);
    const entry = parse_scaled(position.entryPriceScaled);
    const yesScaled = position.side === "YES" ? mark : 10000n - mark;
    const noScaled = 10000n - yesScaled;
    const entryYesScaled = position.side === "YES" ? entry : 10000n - entry;
    return {
        yesScaled,
        noScaled,
        yesPct: yesScaled / 100n,
        yesCents: yesScaled / 100n,
        noCents: noScaled / 100n,
        deltaPct: (yesScaled - entryYesScaled) / 100n,
    };
}

/**
 * Futures rail: renders tournament markets in the same 3-column Liquid Glass
 * window grid as matches, with Polymarket-style YES/NO resolution rows and an
 * expandable 2-column detail view.
 */
export function FuturesRail({ result, exposure, onSelectPosition }: FuturesRailProps) {
    const { tournamentGroups } = result;
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const scrollElementBelowHeader = useCallback(
        (elementId: string, behavior: ScrollBehavior) => {
            const el = document.getElementById(elementId);
            if (el === null) return;
            const topbar = document.querySelector<HTMLElement>(".topbar");
            const scoreStrip = document.querySelector<HTMLElement>(".score-strip");
            const isMobile = window.matchMedia?.("(max-width: 640px)").matches;
            const headerOffset = isMobile
                ? 12
                : (topbar !== null ? 10 + topbar.offsetHeight : 0) +
                  (scoreStrip !== null ? 8 + scoreStrip.offsetHeight : 0) +
                  10;
            const targetY =
                el.getBoundingClientRect().top + window.scrollY - headerOffset;
            window.scrollTo({
                top: Math.max(0, targetY),
                behavior,
            });
        },
        [],
    );

    const setExpandedWithTransition = useCallback(
        (nextId: string | null, shouldScroll = false) => {
            const doc = document as Document & {
                startViewTransition?: (cb: () => void) => void;
            };
            const reducedMotion = window.matchMedia?.(
                "(prefers-reduced-motion: reduce)",
            ).matches;
            if (typeof doc.startViewTransition === "function" && !reducedMotion) {
                doc.startViewTransition(() => {
                    flushSync(() => {
                        setExpandedId(nextId);
                    });
                    if (shouldScroll && nextId !== null) {
                        scrollElementBelowHeader(`futures-card-${nextId}`, "auto");
                    }
                });
            } else {
                setExpandedId(nextId);
                if (shouldScroll && nextId !== null) {
                    window.requestAnimationFrame(() => {
                        scrollElementBelowHeader(
                            `futures-card-${nextId}`,
                            reducedMotion ? "auto" : "smooth",
                        );
                    });
                }
            }
        },
        [scrollElementBelowHeader],
    );

    const toggleGroup = (tournamentId: string) => {
        const nextId = expandedId === tournamentId ? null : tournamentId;
        setExpandedWithTransition(nextId, nextId !== null);
    };

    const handleCardPointerMove = (e: MouseEvent<HTMLElement>) => {
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    if (tournamentGroups.length === 0) {
        return null;
    }

    return (
        <section className="futures-section" aria-label="Futures positions">
            <div className="futures-section-head">
                <h2 className="futures-section-title">Futures &amp; Tournament Markets</h2>
                <span className="pos-sub">
                    {tournamentGroups.length} tournament(s)
                </span>
            </div>

            <div className="match-grid">
                {tournamentGroups.map((group) => {
                    const isExpanded = expandedId === group.tournamentId;
                    const bucket =
                        exposure !== undefined
                            ? exposure.buckets.find((b) => b.key === group.tournamentId)
                            : undefined;
                    const sum = groupPnl(group.positions);
                    const sumClass =
                        sum > 0n ? "match-pnl pos" : sum < 0n ? "match-pnl neg" : "match-pnl";
                    const lead = group.positions[0];
                    const leadOdds = lead ? yesNoScaled(lead) : null;
                    const cardStyle = {
                        viewTransitionName: `futures-card-${group.tournamentId}`,
                    } as CSSProperties;

                    const venues = Array.from(
                        new Set(group.positions.map((p) => p.venue)),
                    ).join(", ");

                    return (
                        <section
                            id={`futures-card-${group.tournamentId}`}
                            key={group.tournamentId}
                            style={cardStyle}
                            className={`match-card futures-window glow-surface${isExpanded ? " is-expanded" : ""}`}
                            aria-label={`${group.label} futures markets`}
                            aria-expanded={isExpanded}
                            tabIndex={0}
                            onClick={() => toggleGroup(group.tournamentId)}
                            onPointerMove={handleCardPointerMove}
                            onKeyDown={(e) => {
                                if (
                                    (e.key === "Enter" || e.key === " ") &&
                                    e.target === e.currentTarget
                                ) {
                                    e.preventDefault();
                                    toggleGroup(group.tournamentId);
                                }
                            }}
                        >
                            <div className="futures-card-top">
                                <div className="futures-card-heading">
                                    <span className="futures-tag">{group.label}</span>
                                    <h3 className="futures-question">
                                        {lead?.marketQuestion ?? group.label}
                                    </h3>
                                </div>
                                {leadOdds !== null && (
                                    <div className="futures-lead-pct">
                                        <span className="futures-pct-num">
                                            {leadOdds.yesPct.toString()}%
                                        </span>
                                        <span className="futures-pct-sub">chance</span>
                                    </div>
                                )}
                            </div>

                            {isExpanded ? (
                                <div className="match-bento">
                                    <div className="bento-col-events">
                                        {lead !== undefined && (
                                            <div className="bento-telemetry-list">
                                                <div className="bento-subhead">Resolution &amp; Rules</div>
                                                <div className="drawer-kv">
                                                    <span className="k">Authority</span>
                                                    <span className="v">
                                                        <span className="authority-chip">
                                                            {lead.resolutionAuthority}
                                                        </span>
                                                    </span>
                                                </div>
                                                {lead.resolvesWhen && (
                                                    <div className="drawer-kv">
                                                        <span className="k">Resolves</span>
                                                        <span className="v">{lead.resolvesWhen}</span>
                                                    </div>
                                                )}
                                                <div className="drawer-kv">
                                                    <span className="k">Venue</span>
                                                    <span className="v">{venues}</span>
                                                </div>
                                                <div className="drawer-kv">
                                                    <span className="k">Dispute</span>
                                                    <span className="v">
                                                        {lead.disputeSignal === true
                                                            ? "Flagged"
                                                            : lead.disputeSignal === false
                                                              ? "None"
                                                              : "Unknown"}
                                                    </span>
                                                </div>
                                                <blockquote className="criteria-quote">
                                                    {lead.criteriaText}
                                                </blockquote>
                                            </div>
                                        )}
                                    </div>

                                    <div className="bento-col-core">
                                        <div className="bento-core-inner">
                                            {leadOdds !== null && (
                                                <div className="implied-row">
                                                    <span className="implied-label">Implied YES</span>
                                                    <div className="implied-bar">
                                                        <div
                                                            className="implied-yes"
                                                            style={{
                                                                width: `${Number(leadOdds.yesScaled) / 100}%`,
                                                            }}
                                                        />
                                                        <div
                                                            className="implied-no"
                                                            style={{
                                                                width: `${Number(leadOdds.noScaled) / 100}%`,
                                                            }}
                                                        />
                                                    </div>
                                                    <span className="implied-pct">
                                                        {leadOdds.yesPct.toString()}%
                                                        {leadOdds.deltaPct !== 0n && (
                                                            <span
                                                                className={`forecast-delta ${leadOdds.deltaPct > 0n ? "up" : "down"}`}
                                                            >
                                                                {" "}
                                                                ({leadOdds.deltaPct > 0n ? "+" : ""}
                                                                {leadOdds.deltaPct.toString()}%)
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                            )}

                                            <div className="diverging-stats">
                                                {group.positions.map((position, index) => {
                                                    const odds = yesNoScaled(position);
                                                    const noPct = 100n - odds.yesPct;
                                                    return (
                                                        <div
                                                            className="diverging-stat-row"
                                                            key={`div-${position.marketId}:${index}`}
                                                        >
                                                            <span className="stat-value home">
                                                                {odds.yesPct.toString()}%
                                                            </span>
                                                            <div className="diverging-center">
                                                                <span className="stat-label">
                                                                    {position.marketQuestion ??
                                                                        shortMarketLabel(position)}
                                                                </span>
                                                                <div
                                                                    className="diverging-track"
                                                                    aria-hidden="true"
                                                                >
                                                                    <div className="diverging-half left">
                                                                        <div
                                                                            className="diverging-fill home"
                                                                            style={{
                                                                                width: `${Math.min(100, Math.max(4, Number(odds.yesPct)))}%`,
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <div className="diverging-half right">
                                                                        <div
                                                                            className="diverging-fill away"
                                                                            style={{
                                                                                width: `${Math.min(100, Math.max(4, Number(noPct)))}%`,
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <span className="stat-value away">
                                                                {noPct.toString()}%
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            <div className="futures-expanded-table">
                                                {group.positions.map((position, index) => {
                                                    const odds = yesNoScaled(position);
                                                    const posExp = exposure_cents(
                                                        parse_scaled(position.markPriceScaled),
                                                        position.sizeCents,
                                                    );
                                                    return (
                                                        <div
                                                            className="futures-outcome-row is-expanded-row"
                                                            key={`${position.marketId}:${index}`}
                                                        >
                                                            <div className="futures-outcome-info">
                                                                <span className="futures-outcome-name">
                                                                    {position.marketQuestion ??
                                                                        shortMarketLabel(position)}
                                                                </span>
                                                                <span className="pos-sub">
                                                                    {dollars(posExp)} exp · {position.venue}
                                                                </span>
                                                            </div>
                                                            <span className="futures-outcome-pct">
                                                                {odds.yesPct.toString()}%
                                                            </span>
                                                            <button
                                                                type="button"
                                                                className={`yn-pill yes${position.side === "YES" ? " is-held" : ""}`}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    onSelectPosition(position);
                                                                }}
                                                            >
                                                                Yes {odds.yesCents.toString()}¢
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={`yn-pill no${position.side === "NO" ? " is-held" : ""}`}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    onSelectPosition(position);
                                                                }}
                                                            >
                                                                No {odds.noCents.toString()}¢
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bento-col-market">
                                        <div className="expanded-positions-head">
                                            Your Futures Position ({group.positions.length})
                                        </div>
                                        {group.positions.map((position, index) => {
                                            const pnl = positionPnl(position);
                                            const pnlClass =
                                                pnl > 0n
                                                    ? "pos-pnl pos"
                                                    : pnl < 0n
                                                      ? "pos-pnl neg"
                                                      : "pos-pnl";
                                            const posExp = exposure_cents(
                                                parse_scaled(position.markPriceScaled),
                                                position.sizeCents,
                                            );
                                            const entryCents = parse_scaled(position.entryPriceScaled) / 100n;
                                            const markCents = parse_scaled(position.markPriceScaled) / 100n;
                                            return (
                                                <div
                                                    className="futures-summary-box"
                                                    key={`sum-${position.marketId}:${index}`}
                                                >
                                                    <div className="drawer-kv">
                                                        <span className="k">Held side</span>
                                                        <span
                                                            className={`pos-side ${position.side === "YES" ? "yes" : "no"}`}
                                                        >
                                                            {position.side}
                                                        </span>
                                                    </div>
                                                    <div className="drawer-kv">
                                                        <span className="k">Entry / Mark</span>
                                                        <span className="v">
                                                            {entryCents.toString()}¢ / {markCents.toString()}¢
                                                        </span>
                                                    </div>
                                                    <div className="drawer-kv">
                                                        <span className="k">Size / Max payout</span>
                                                        <span className="v">
                                                            {dollars(position.sizeCents)} /{" "}
                                                            {dollars(max_payout_cents(position.sizeCents))}
                                                        </span>
                                                    </div>
                                                    <div className="drawer-kv">
                                                        <span className="k">Exposure</span>
                                                        <span className="v">{dollars(posExp)}</span>
                                                    </div>
                                                    <div className="drawer-kv">
                                                        <span className="k">Unrealized PnL</span>
                                                        <span className={pnlClass}>
                                                            {format_cents_signed(pnl)}
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="btn-glass futures-inspect-btn"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onSelectPosition(position);
                                                        }}
                                                    >
                                                        Inspect &amp; Verify Provenance
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="futures-outcomes-list">
                                        {group.positions.map((position, index) => {
                                            const odds = yesNoScaled(position);
                                            return (
                                                <div
                                                    className="futures-outcome-row"
                                                    key={`${position.marketId}:${index}`}
                                                >
                                                    <span
                                                        className="futures-outcome-name"
                                                        title={
                                                            position.marketQuestion ??
                                                            shortMarketLabel(position)
                                                        }
                                                    >
                                                        {position.marketQuestion ??
                                                            shortMarketLabel(position)}
                                                    </span>
                                                    <span className="futures-outcome-pct">
                                                        {odds.yesPct.toString()}%
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className={`yn-pill yes${position.side === "YES" ? " is-held" : ""}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onSelectPosition(position);
                                                        }}
                                                    >
                                                        Yes {odds.yesCents.toString()}¢
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`yn-pill no${position.side === "NO" ? " is-held" : ""}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onSelectPosition(position);
                                                        }}
                                                    >
                                                        No {odds.noCents.toString()}¢
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className="futures-card-foot">
                                        <span className="pos-sub">
                                            {bucket !== undefined
                                                ? `${dollars(bucket.exposureCents)} exp`
                                                : `${group.positions.length} pos`}{" "}
                                            · {venues}
                                        </span>
                                        <span className={sumClass} key={sum.toString()}>
                                            {format_cents_signed(sum)}
                                        </span>
                                    </div>
                                </>
                            )}
                        </section>
                    );
                })}
            </div>
        </section>
    );
}

export default FuturesRail;
