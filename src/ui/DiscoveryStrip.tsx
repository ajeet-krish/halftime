import type { Match, Position } from "../data/source";
import type { CatalogMarket } from "../domain/discovery";
import { suggestMarkets } from "../domain/discovery";

interface DiscoveryStripProps {
    matches: Match[];
    positions: Position[];
    catalog: CatalogMarket[];
}

/**
 * Renders a scaled integer decimal string (10000 = $1.00) as a dollar string
 * with two fractional digits, using bigint arithmetic only.
 */
function scaledToDollar(s: string): string {
    const scaled = BigInt(s);
    const neg = scaled < 0n;
    const abs = neg ? -scaled : scaled;
    const cents = abs / 100n;
    const whole = cents / 100n;
    const frac = cents % 100n;
    const fracStr = frac < 10n ? `0${frac}` : `${frac}`;
    return `${neg ? "-" : ""}$${whole}.${fracStr}`;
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

/**
 * Display-only discovery strip placed between the match rail and the footer.
 * Suggestions come from the rules in domain/discovery, and every entry shown
 * is linked to something the fan already holds. Cards with a venue URL open
 * the host market in a new tab; no advice or trade execution happens here.
 */
export function DiscoveryStrip({ matches, positions, catalog }: DiscoveryStripProps) {
    const suggestions = suggestMarkets({ matches, positions, catalog });

    if (suggestions.length === 0) {
        return (
            <section className="discovery-strip" aria-label="Suggested markets">
                <p className="discovery-empty">
                    No suggestions yet: hold a position to see connected markets.
                </p>
            </section>
        );
    }

    return (
        <section className="discovery-strip" aria-label="Suggested markets">
            <h2 className="discovery-title">Suggested because of your positions</h2>
            <div className="discovery-row">
                {suggestions.map((suggestion) => {
                    const market = suggestion.market;
                    return (
                        <article className="discovery-card" key={market.marketId}>
                            <p className="discovery-rationale">{suggestion.rationale}</p>
                            <p className="discovery-question">{market.question}</p>
                            <div className="discovery-meta">
                                <span className="discovery-type">
                                    {marketTypeLabel(market.marketType)}
                                </span>
                                <span className="discovery-price">
                                    Entry {scaledToDollar(market.entryPriceScaled)}
                                </span>
                            </div>
                            {market.url && (
                                <a
                                    className="discovery-link"
                                    href={market.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    View on {market.venue ?? "venue"} ↗
                                </a>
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
