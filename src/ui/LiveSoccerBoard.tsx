import { useCallback, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { LiveSoccerFixture } from "../data/espnBoard";
import type { Match } from "../data/source";
import type { MatchStats } from "../data/statsSource";
import { parse_scaled } from "../domain/money";
import { ExternalLinkIcon } from "./Icons";
import { MatchStory } from "./MatchStory";

interface LiveSoccerBoardProps {
    fixtures: LiveSoccerFixture[];
    loading: boolean;
    statsByMatch?: Record<string, MatchStats | null>;
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

function kickoffLabel(kickoffTs: number): string {
    const d = new Date(kickoffTs);
    const hh = d.getHours().toString().padStart(2, "0");
    const mm = d.getMinutes().toString().padStart(2, "0");
    return `${hh}:${mm}`;
}

function statusText(match: Match): string {
    if (match.score !== null) {
        return match.score.clockLabel;
    }
    return kickoffLabel(match.kickoffTs);
}

function parseClockMinute(match: Match): number | null {
    const label = match.score?.clockLabel ?? null;
    if (label === null) return null;
    const m = /^(\d+)/.exec(label);
    return m === null ? null : Number(m[1]);
}

/** Scaled integer price (10000 = 100%) as an integer percent label, BigInt only. */
function impliedPct(scaled: string): string {
    return `${(parse_scaled(scaled) / 100n).toString()}%`;
}

/**
 * Live Soccer Board: pairs today's ESPN soccer matches with live Polymarket
 * Gamma odds and direct event deep links in the 3-column expandable HUD grid.
 */
export function LiveSoccerBoard({
    fixtures,
    loading,
    statsByMatch,
    hasActiveFilters = false,
    onClearFilters,
}: LiveSoccerBoardProps) {
    const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

    const scrollElementBelowHeader = useCallback(
        (elementId: string, behavior: ScrollBehavior) => {
            const el = document.getElementById(elementId);
            if (el === null) return;
            const topbar = document.querySelector<HTMLElement>(".topbar");
            const headerOffset =
                topbar !== null
                    ? topbar.getBoundingClientRect().bottom + 14
                    : 96;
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
                        setExpandedMatchId(nextId);
                    });
                    if (shouldScroll && nextId !== null) {
                        scrollElementBelowHeader(`live-card-${nextId}`, "auto");
                    }
                });
            } else {
                setExpandedMatchId(nextId);
                if (shouldScroll && nextId !== null) {
                    window.requestAnimationFrame(() => {
                        scrollElementBelowHeader(
                            `live-card-${nextId}`,
                            reducedMotion ? "auto" : "smooth",
                        );
                    });
                }
            }
        },
        [scrollElementBelowHeader],
    );

    const toggleMatch = (matchId: string) => {
        const nextId = expandedMatchId === matchId ? null : matchId;
        setExpandedWithTransition(nextId, nextId !== null);
    };

    const focusMatch = useCallback(
        (matchId: string) => {
            if (expandedMatchId !== matchId) {
                setExpandedWithTransition(matchId, true);
            } else {
                scrollElementBelowHeader(`live-card-${matchId}`, "smooth");
            }
        },
        [expandedMatchId, setExpandedWithTransition, scrollElementBelowHeader],
    );

    const handleCardPointerMove = (e: MouseEvent<HTMLElement>) => {
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    if (loading && fixtures.length === 0) {
        return (
            <div className="match-grid" aria-label="Loading live soccer board">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div className="skeleton-card" key={i} aria-hidden="true">
                        <div className="glass-skeleton sk-row" />
                        <div className="glass-skeleton sk-row sm" />
                        <div className="glass-skeleton sk-row lg" />
                    </div>
                ))}
            </div>
        );
    }

    if (fixtures.length === 0) {
        if (hasActiveFilters && onClearFilters) {
            return (
                <div className="empty-state-card">
                    <span>No live soccer matches match your current search or league filter.</span>
                    <button type="button" className="btn-glass" onClick={onClearFilters}>
                        Clear filters
                    </button>
                </div>
            );
        }
        return (
            <div className="empty-state-card">
                <span>No ESPN soccer matches returned for today&apos;s board right now.</span>
            </div>
        );
    }

    return (
        <>
            <div className="score-strip" role="list" aria-label="Live soccer scoreboard">
                {fixtures.map(({ match }) => (
                    <button
                        type="button"
                        key={match.id}
                        role="listitem"
                        className={`score-chip${match.status === "LIVE" ? " is-live" : ""}${expandedMatchId === match.id ? " is-selected" : ""}`}
                        onClick={() => focusMatch(match.id)}
                        title={`Jump to ${match.teamA} vs ${match.teamB}`}
                    >
                        <span className="team-abbr">{abbr(match.teamA)}</span>
                        <span className="chip-score">
                            {match.score !== null
                                ? `${match.score.a}-${match.score.b}`
                                : "vs"}
                        </span>
                        <span className="chip-clock">
                            {match.score !== null
                                ? match.score.clockLabel
                                : kickoffLabel(match.kickoffTs)}
                        </span>
                    </button>
                ))}
            </div>

            <div className="match-grid" aria-label="Today's live soccer board">
                {fixtures.map(({ match, markets }) => {
                    const scoreText =
                        match.score !== null
                            ? `${match.score.a}-${match.score.b}`
                            : "vs";
                    const isExpanded = expandedMatchId === match.id;
                    const stats = (statsByMatch ?? {})[match.id] ?? null;
                    const leadMarket = markets[0];
                    const leadYesScaled = leadMarket ? parse_scaled(leadMarket.entryPriceScaled) : null;
                    const leadYesPct = leadYesScaled !== null ? leadYesScaled / 100n : null;
                    const leadNoPct = leadYesPct !== null ? 100n - leadYesPct : null;
                    const leadYesWidth = leadYesScaled !== null ? Number(leadYesScaled) / 100 : 50;
                    const cardStyle = {
                        viewTransitionName: `live-card-${match.id}`,
                    } as CSSProperties;

                    const marketsList =
                        markets.length > 0 ? (
                            <div className="board-markets">
                                {markets.map((market) => (
                                    <div className="board-market-row" key={market.marketId}>
                                        <span className="board-market-q">{market.question}</span>
                                        <span className="board-market-odds">
                                            {impliedPct(market.entryPriceScaled)}
                                        </span>
                                        {market.url && (
                                            <a
                                                className="discovery-link"
                                                href={market.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                Polymarket <ExternalLinkIcon width={12} height={12} />
                                            </a>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="board-no-markets">
                                No active Polymarket soccer market matched for this fixture.
                            </p>
                        );

                    return (
                        <section
                            id={`live-card-${match.id}`}
                            className={`match-card glow-surface${match.status === "LIVE" ? " is-live" : ""}${isExpanded ? " is-expanded" : ""}`}
                            key={match.id}
                            style={cardStyle}
                            aria-label={`${match.teamA} versus ${match.teamB}`}
                            aria-expanded={isExpanded}
                            tabIndex={0}
                            onClick={() => toggleMatch(match.id)}
                            onPointerMove={handleCardPointerMove}
                            onKeyDown={(e) => {
                                if (
                                    (e.key === "Enter" || e.key === " ") &&
                                    e.target === e.currentTarget
                                ) {
                                    e.preventDefault();
                                    toggleMatch(match.id);
                                }
                            }}
                        >
                            <div className="match-header">
                                <div className="match-teams">
                                    <span className="team-abbr">{abbr(match.teamA)}</span>
                                    <span className="score-bug">
                                        <span className="score-flip">{scoreText}</span>
                                    </span>
                                    <span className="team-abbr">{abbr(match.teamB)}</span>
                                </div>
                                <div className="match-meta">
                                    <span className="competition">{match.competition}</span>
                                    {match.status === "LIVE" && match.score !== null ? (
                                        <span className="live-pill">{match.score.clockLabel}</span>
                                    ) : (
                                        <span>{statusText(match)}</span>
                                    )}
                                </div>
                            </div>

                            <div className="board-teams-line">
                                <span>{match.teamA}</span>
                                <span className="pos-sub">vs</span>
                                <span>{match.teamB}</span>
                            </div>

                            {isExpanded ? (
                                <div className="match-expanded-body">
                                    <div className="match-expanded-main">
                                        {leadYesPct !== null && leadNoPct !== null && (
                                            <div className="implied-row">
                                                <span className="implied-label">Lead market</span>
                                                <div className="implied-bar">
                                                    <div
                                                        className="implied-yes"
                                                        style={{ width: `${leadYesWidth}%` }}
                                                    />
                                                    <div
                                                        className="implied-no"
                                                        style={{ width: `${100 - leadYesWidth}%` }}
                                                    />
                                                </div>
                                                <span className="implied-pct">
                                                    {leadYesPct.toString()}% / {leadNoPct.toString()}%
                                                </span>
                                            </div>
                                        )}
                                        {stats !== null ? (
                                            <MatchStory
                                                stats={stats}
                                                homeLabel={match.teamA}
                                                awayLabel={match.teamB}
                                                clockMinute={parseClockMinute(match)}
                                            />
                                        ) : (
                                            <div className="match-story">
                                                <p className="xg-caption">
                                                    ESPN live fixture feed paired with {markets.length} active Polymarket market(s). Click any Polymarket link on the right to inspect orderbook depth.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                    <div className="match-expanded-side">
                                        <div className="expanded-positions-head">
                                            Polymarket markets ({markets.length})
                                        </div>
                                        {marketsList}
                                    </div>
                                </div>
                            ) : (
                                marketsList
                            )}
                        </section>
                    );
                })}
            </div>
        </>
    );
}
