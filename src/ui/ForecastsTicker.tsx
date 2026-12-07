import { useState } from "react";
import type { Match, Position } from "../data/source";
import type { CatalogMarket } from "../domain/discovery";
import { parse_scaled } from "../domain/money";

interface ForecastsTickerProps {
    matches: Match[];
    positions: Position[];
    catalog: CatalogMarket[];
    onSelectMatch?: (matchId: string) => void;
}

interface TickerEntry {
    id: string;
    label: string;
    pct: string;
    deltaPct: number | null;
    matchId?: string;
    url?: string;
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

export function ForecastsTicker({
    matches,
    positions,
    catalog,
    onSelectMatch,
}: ForecastsTickerProps) {
    const [paused, setPaused] = useState(() =>
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    );

    const items: TickerEntry[] = [];

    for (const match of matches) {
        const anchor = positions.find((p) => p.matchId === match.id);
        if (anchor === undefined) continue;
        const mark = parse_scaled(anchor.markPriceScaled);
        const entry = parse_scaled(anchor.entryPriceScaled);
        const impliedYes = anchor.side === "YES" ? mark : 10000n - mark;
        const entryYes = anchor.side === "YES" ? entry : 10000n - entry;
        const pct = (impliedYes / 100n).toString();
        const delta = Number((impliedYes - entryYes) / 100n);
        items.push({
            id: `m-${match.id}`,
            label: `${abbr(match.teamA)} vs ${abbr(match.teamB)}`,
            pct: `${pct}%`,
            deltaPct: delta,
            matchId: match.id,
        });
    }

    for (const market of catalog.slice(0, 8)) {
        const pct = (parse_scaled(market.entryPriceScaled) / 100n).toString();
        items.push({
            id: `c-${market.marketId}`,
            label: market.question,
            pct: `${pct}%`,
            deltaPct: null,
            url: market.url,
        });
    }

    if (items.length === 0) {
        return null;
    }

    const renderPill = (item: TickerEntry, keyPrefix: string) => {
        const deltaText =
            item.deltaPct !== null && item.deltaPct !== 0
                ? `${item.deltaPct > 0 ? "+" : ""}${item.deltaPct}%`
                : null;
        const deltaClass =
            item.deltaPct !== null && item.deltaPct > 0
                ? "forecast-delta up"
                : item.deltaPct !== null && item.deltaPct < 0
                  ? "forecast-delta down"
                  : "forecast-delta";

        if (item.matchId !== undefined && onSelectMatch !== undefined) {
            return (
                <button
                    type="button"
                    key={`${keyPrefix}-${item.id}`}
                    className="forecast-pill"
                    onClick={() => onSelectMatch(item.matchId!)}
                >
                    <span className="forecast-label">{item.label}</span>
                    <span className="forecast-pct">{item.pct}</span>
                    {deltaText !== null && (
                        <span className={deltaClass}>{deltaText}</span>
                    )}
                </button>
            );
        }

        if (item.url !== undefined) {
            return (
                <a
                    key={`${keyPrefix}-${item.id}`}
                    className="forecast-pill"
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <span className="forecast-label">{item.label}</span>
                    <span className="forecast-pct">{item.pct}</span>
                </a>
            );
        }

        return (
            <span key={`${keyPrefix}-${item.id}`} className="forecast-pill">
                <span className="forecast-label">{item.label}</span>
                <span className="forecast-pct">{item.pct}</span>
            </span>
        );
    };

    return (
        <section
            className="forecasts-bar"
            aria-label="Weekly forecasts and market trends"
        >
            <div className="forecasts-head">
                <span className="forecasts-title">Weekly Forecasts</span>
                <button
                    type="button"
                    className="forecasts-pause"
                    aria-label={paused ? "Resume forecast ticker" : "Pause forecast ticker"}
                    aria-pressed={paused}
                    onClick={() => setPaused((p) => !p)}
                >
                    {paused ? "▶" : "❚❚"}
                </button>
            </div>
            <div className={`forecasts-viewport${paused ? " is-paused" : ""}`}>
                <div className="forecasts-track">
                    {items.map((item) => renderPill(item, "a"))}
                    {items.map((item) => renderPill(item, "b"))}
                </div>
            </div>
        </section>
    );
}
