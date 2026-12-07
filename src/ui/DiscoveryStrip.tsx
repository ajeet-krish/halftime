import type { MouseEvent } from "react";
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
    yesPct: bigint;
    yesCents: bigint;
    noCents: bigint;
} {
    const yesScaled = parse_scaled(entryPriceScaled);
    const noScaled = 10000n - yesScaled;
    return {
        yesPct: yesScaled / 100n,
        yesCents: yesScaled / 100n,
        noCents: noScaled / 100n,
    };
}

/**
 * Display-only discovery strip placed between the match rail and the footer.
 * Suggestions come from the rules in domain/discovery, and every entry shown
 * is linked to something the fan already holds. Cards with a venue URL open
 * the host market in a new tab; no advice or trade execution happens here.
 */
export function DiscoveryStrip({ matches, positions, catalog }: DiscoveryStripProps) {
    const suggestions = suggestMarkets({ matches, positions, catalog });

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

                    return (
                        <article
                            className="match-card futures-window glow-surface"
                            key={market.marketId}
                            onPointerMove={handleCardPointerMove}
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
                                    {market.url ? (
                                        <>
                                            <a
                                                className="yn-pill yes"
                                                href={market.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                Yes {odds.yesCents.toString()}¢
                                            </a>
                                            <a
                                                className="yn-pill no"
                                                href={market.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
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
                                    )}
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
                                    >
                                        View on {market.venue ?? "venue"}{" "}
                                        <ExternalLinkIcon width={12} height={12} />
                                    </a>
                                )}
                            </div>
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
