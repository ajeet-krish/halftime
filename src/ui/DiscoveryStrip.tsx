import { useCallback, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { Match, Position } from "../data/source";
import type { CatalogMarket } from "../domain/discovery";
import { suggestMarkets } from "../domain/discovery";
import { parse_scaled } from "../domain/money";
import { ExternalLinkIcon } from "./Icons";

interface DiscoveryStripProps {
    matches: Match[];
    positions: Position[];
    catalog: CatalogMarket[];
}

function marketTypeLabel(marketType: CatalogMarket["marketType"]): string {
    if (marketType === "FUTURES") {
        return "Futures";
    }
    if (marketType === "PROP") {
        return "Prop";
    }
    return "Match result";
}

function yesNoFromScaled(entryPriceScaled: string): {
    yesScaled: bigint;
    noScaled: bigint;
    yesPct: bigint;
    noPct: bigint;
    yesCents: bigint;
    noCents: bigint;
} {
    const yesScaled = parse_scaled(entryPriceScaled);
    const noScaled = 10000n - yesScaled;
    return {
        yesScaled,
        noScaled,
        yesPct: yesScaled / 100n,
        noPct: noScaled / 100n,
        yesCents: yesScaled / 100n,
        noCents: noScaled / 100n,
    };
}

/**
 * Display-only discovery strip placed between the match rail and the footer.
 * Suggestions come from the rules in domain/discovery, and every entry shown
 * is linked to something the fan already holds. Cards expand into the unified
 * 3-column bento telemetry grid; no advice or trade execution happens here.
 */
export function DiscoveryStrip({ matches, positions, catalog }: DiscoveryStripProps) {
    const suggestions = suggestMarkets({ matches, positions, catalog });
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
                        scrollElementBelowHeader(`discovery-card-${nextId}`, "auto");
                    }
                });
            } else {
                setExpandedId(nextId);
                if (shouldScroll && nextId !== null) {
                    window.requestAnimationFrame(() => {
                        scrollElementBelowHeader(
                            `discovery-card-${nextId}`,
                            reducedMotion ? "auto" : "smooth",
                        );
                    });
                }
            }
        },
        [scrollElementBelowHeader],
    );

    const toggleCard = (marketId: string) => {
        const nextId = expandedId === marketId ? null : marketId;
        setExpandedWithTransition(nextId, nextId !== null);
    };

    const handleCardPointerMove = (e: MouseEvent<HTMLElement>) => {
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    if (suggestions.length === 0) {
        return (
            <section className="futures-section discovery-section" aria-label="Suggested markets">
                <p className="discovery-empty">
                    No suggestions yet: hold a position to see connected markets.
                </p>
            </section>
        );
    }

    return (
        <section className="futures-section discovery-section" aria-label="Suggested markets">
            <div className="futures-section-head">
                <h2 className="futures-section-title">Suggested because of your positions</h2>
                <span className="pos-sub">{suggestions.length} linked</span>
            </div>

            <div className="match-grid">
                {suggestions.map((suggestion) => {
                    const market = suggestion.market;
                    const odds = yesNoFromScaled(market.entryPriceScaled);
                    const isExpanded = expandedId === market.marketId;
                    const cardStyle = {
                        viewTransitionName: `discovery-card-${market.marketId}`,
                    } as CSSProperties;

                    const yesNoPills = market.url ? (
                        <>
                            <a
                                className="yn-pill yes"
                                href={market.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                            >
                                Yes {odds.yesCents.toString()}¢
                            </a>
                            <a
                                className="yn-pill no"
                                href={market.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                            >
                                No {odds.noCents.toString()}¢
                            </a>
                        </>
                    ) : (
                        <>
                            <span className="yn-pill yes">
                                Yes {odds.yesCents.toString()}¢
                            </span>
                            <span className="yn-pill no">
                                No {odds.noCents.toString()}¢
                            </span>
                        </>
                    );

                    return (
                        <article
                            id={`discovery-card-${market.marketId}`}
                            className={`match-card futures-window glow-surface${isExpanded ? " is-expanded" : ""}`}
                            key={market.marketId}
                            style={cardStyle}
                            aria-expanded={isExpanded}
                            tabIndex={0}
                            onClick={() => toggleCard(market.marketId)}
                            onPointerMove={handleCardPointerMove}
                            onKeyDown={(e) => {
                                if (
                                    (e.key === "Enter" || e.key === " ") &&
                                    e.target === e.currentTarget
                                ) {
                                    e.preventDefault();
                                    toggleCard(market.marketId);
                                }
                            }}
                        >
                            <div className="futures-card-top">
                                <div className="futures-card-heading">
                                    <span className="futures-tag">
                                        {marketTypeLabel(market.marketType)}
                                    </span>
                                    <h3 className="futures-question">{market.question}</h3>
                                </div>
                                <div className="futures-lead-pct">
                                    <span className="futures-pct-num">
                                        {odds.yesPct.toString()}%
                                    </span>
                                    <span className="futures-pct-sub">chance</span>
                                </div>
                            </div>

                            {isExpanded ? (
                                <div className="match-bento">
                                    <div className="bento-col-events">
                                        <div className="bento-telemetry-list">
                                            <div className="bento-subhead">Why suggested</div>
                                            <div className="drawer-kv">
                                                <span className="k">Link</span>
                                                <span className="v">{suggestion.rationale}</span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Type</span>
                                                <span className="v">
                                                    {marketTypeLabel(market.marketType)}
                                                </span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Venue</span>
                                                <span className="v">{market.venue ?? "venue"}</span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Market ID</span>
                                                <span className="v">{market.marketId}</span>
                                            </div>
                                            <p className="xg-caption">
                                                Linked to an active holding. Display only, no trade execution.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="bento-col-core">
                                        <div className="bento-core-inner">
                                            <div className="implied-row">
                                                <span className="implied-label">Implied YES</span>
                                                <div className="implied-bar">
                                                    <div
                                                        className="implied-yes"
                                                        style={{
                                                            width: `${Number(odds.yesScaled) / 100}%`,
                                                        }}
                                                    />
                                                    <div
                                                        className="implied-no"
                                                        style={{
                                                            width: `${Number(odds.noScaled) / 100}%`,
                                                        }}
                                                    />
                                                </div>
                                                <span className="implied-pct">
                                                    {odds.yesPct.toString()}% / {odds.noPct.toString()}%
                                                </span>
                                            </div>

                                            <div className="diverging-stats">
                                                <div className="diverging-stat-row">
                                                    <span className="stat-value home">
                                                        {odds.yesPct.toString()}%
                                                    </span>
                                                    <div className="diverging-center">
                                                        <span className="stat-label">
                                                            YES vs NO implied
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
                                                                        width: `${Math.min(100, Math.max(4, Number(odds.noPct)))}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="stat-value away">
                                                        {odds.noPct.toString()}%
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="futures-expanded-table">
                                                <div className="futures-outcome-row is-expanded-row">
                                                    <div className="futures-outcome-info">
                                                        <span className="futures-outcome-name">
                                                            {market.question}
                                                        </span>
                                                        <span className="pos-sub">
                                                            {suggestion.rationale}
                                                        </span>
                                                    </div>
                                                    <span className="futures-outcome-pct">
                                                        {odds.yesPct.toString()}%
                                                    </span>
                                                    {yesNoPills}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bento-col-market">
                                        <div className="expanded-positions-head">Venue Market</div>
                                        <div className="futures-summary-box">
                                            <div className="drawer-kv">
                                                <span className="k">Implied YES</span>
                                                <span className="v">{odds.yesCents.toString()}¢</span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Implied NO</span>
                                                <span className="v">{odds.noCents.toString()}¢</span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Venue</span>
                                                <span className="v">{market.venue ?? "venue"}</span>
                                            </div>
                                            <div className="drawer-kv">
                                                <span className="k">Category</span>
                                                <span className="v">
                                                    {marketTypeLabel(market.marketType)}
                                                </span>
                                            </div>
                                            {market.url && (
                                                <a
                                                    className="btn-glass futures-inspect-btn"
                                                    href={market.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    View on {market.venue ?? "venue"}{" "}
                                                    <ExternalLinkIcon width={12} height={12} />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="futures-outcomes-list">
                                        <div className="futures-outcome-row">
                                            <span
                                                className="futures-outcome-name"
                                                title={suggestion.rationale}
                                            >
                                                {suggestion.rationale}
                                            </span>
                                            <span className="futures-outcome-pct">
                                                {odds.yesPct.toString()}%
                                            </span>
                                            {yesNoPills}
                                        </div>
                                    </div>

                                    <div className="futures-card-foot">
                                        <span className="pos-sub">{market.venue ?? "venue"}</span>
                                        {market.url && (
                                            <a
                                                className="discovery-link"
                                                href={market.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                View on {market.venue ?? "venue"}{" "}
                                                <ExternalLinkIcon width={12} height={12} />
                                            </a>
                                        )}
                                    </div>
                                </>
                            )}
                        </article>
                    );
                })}
            </div>

            <p
                className="discovery-note"
                title="Rules: entries linked to a held match rank first, then held team, then held tournament. Entries with no link to a holding are excluded."
            >
                Ranking: held match, then held team, then held tournament. Suggestions with
                no link to your positions are never shown.
            </p>
        </section>
    );
}
