import { useCallback, useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { LiveSoccerFixture } from "../data/espnBoard";
import type { Match } from "../data/source";
import type { MatchStats } from "../data/statsSource";
import { parse_scaled } from "../domain/money";
import { ExternalLinkIcon } from "./Icons";
import { MatchStatsCore, SeasonMatrix } from "./MatchStory";
import { MatchEvents } from "./MatchEvents";

interface LiveSoccerBoardProps {
    fixtures: LiveSoccerFixture[];
    loading: boolean;
    dateKey: string;
    onDateChange: (dateKey: string) => void;
    statsByMatch?: Record<string, MatchStats | null>;
    loadingStatsMatchId?: string | null;
    onExpandMatch?: (match: Match) => void;
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
    externalFocusMatchId?: string | null;
    onExternalFocusHandled?: () => void;
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

function pad2(n: number): string {
    return n.toString().padStart(2, "0");
}

/** Local calendar date as YYYY-MM-DD. */
export function todayDateKey(ts: number = Date.now()): string {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function shiftDateKey(dateKey: string, days: number): string {
    const [y, m, d] = dateKey.split("-").map(Number);
    return todayDateKey(new Date(y, m - 1, d + days).getTime());
}

function kickoffDateLabel(kickoffTs: number): string {
    return new Date(kickoffTs).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
    });
}

function kickoffLabel(kickoffTs: number): string {
    const d = new Date(kickoffTs);
    const hh = d.getHours().toString().padStart(2, "0");
    const mm = d.getMinutes().toString().padStart(2, "0");
    return `${kickoffDateLabel(kickoffTs)} ${hh}:${mm}`;
}

function statusText(match: Match): string {
    if (match.score !== null) {
        return match.status === "LIVE"
            ? match.score.clockLabel
            : `${match.score.clockLabel} · ${kickoffLabel(match.kickoffTs)}`;
    }
    return kickoffLabel(match.kickoffTs);
}

function parseClockMinute(match: Match): number | null {
    const label = match.score?.clockLabel ?? null;
    if (label === null) return null;
    const m = /^(\d+)/.exec(label);
    return m === null ? null : Number(m[1]);
}

function yesNoFromScaled(scaled: string): {
    yesPct: bigint;
    yesCents: bigint;
    noCents: bigint;
    yesWidth: number;
} {
    const yesScaled = parse_scaled(scaled);
    const noScaled = 10000n - yesScaled;
    return {
        yesPct: yesScaled / 100n,
        yesCents: yesScaled / 100n,
        noCents: noScaled / 100n,
        yesWidth: Number(yesScaled) / 100,
    };
}

/**
 * Live Soccer Board: pairs today's ESPN soccer matches with live Polymarket
 * Gamma odds and direct event deep links, matching Demo Slate's MatchRail
 * positioning, View Transition expansion, and 2-column expanded layout.
 */
function LiveSoccerBoardBody({
    fixtures,
    loading,
    statsByMatch,
    loadingStatsMatchId = null,
    onExpandMatch,
    hasActiveFilters = false,
    onClearFilters,
    externalFocusMatchId,
    onExternalFocusHandled,
}: Omit<LiveSoccerBoardProps, "dateKey" | "onDateChange">) {
    const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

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
        if (nextId !== null) {
            const target = fixtures.find((f) => f.match.id === nextId)?.match;
            if (target !== undefined) {
                onExpandMatch?.(target);
            }
        }
        setExpandedWithTransition(nextId, nextId !== null);
    };

    const focusMatch = useCallback(
        (matchId: string) => {
            const target = fixtures.find((f) => f.match.id === matchId)?.match;
            if (target !== undefined) {
                onExpandMatch?.(target);
            }
            if (expandedMatchId !== matchId) {
                setExpandedWithTransition(matchId, true);
            } else {
                scrollElementBelowHeader(`live-card-${matchId}`, "smooth");
            }
        },
        [expandedMatchId, fixtures, onExpandMatch, setExpandedWithTransition, scrollElementBelowHeader],
    );

    useEffect(() => {
        if (externalFocusMatchId) {
            focusMatch(externalFocusMatchId);
            onExternalFocusHandled?.();
        }
    }, [externalFocusMatchId, focusMatch, onExternalFocusHandled]);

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
                <span>No ESPN soccer matches returned for this date.</span>
            </div>
        );
    }

    const liveFixturesCount = fixtures.filter((f) => f.match.status === "LIVE").length;
    const totalMarketsCount = fixtures.reduce((acc, f) => acc + f.markets.length, 0);

    return (
        <>
            <div className="slate-exposure" aria-label="Live board summary">
                <span className="exp-label">Board</span>
                <span className="exp-total">{fixtures.length} matches</span>
                <span className="exp-side">LIVE {liveFixturesCount}</span>
                <span className="exp-side">MARKETS {totalMarketsCount}</span>
            </div>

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
                            {match.status === "LIVE" && match.score !== null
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
                    const leadOdds = leadMarket ? yesNoFromScaled(leadMarket.entryPriceScaled) : null;
                    const cardStyle = {
                        viewTransitionName: `live-card-${match.id}`,
                    } as CSSProperties;

                    const impliedBlock =
                        leadOdds !== null ? (
                            <div
                                className="implied-row"
                                title="Implied probability from lead Polymarket market, not a prediction"
                            >
                                <span className="implied-label">Implied</span>
                                <div className="implied-bar">
                                    <div
                                        className="implied-yes"
                                        style={{ width: `${leadOdds.yesWidth}%` }}
                                    />
                                    <div
                                        className="implied-no"
                                        style={{ width: `${100 - leadOdds.yesWidth}%` }}
                                    />
                                </div>
                                <span className="implied-pct">
                                    {leadOdds.yesPct.toString()}% / {(100n - leadOdds.yesPct).toString()}%
                                </span>
                            </div>
                        ) : null;

                    const marketsList =
                        markets.length > 0 ? (
                            <div className="board-markets">
                                {markets.map((market) => {
                                    const odds = yesNoFromScaled(market.entryPriceScaled);
                                    return (
                                        <div className="board-market-row" key={market.marketId}>
                                            <span className="board-market-q">{market.question}</span>
                                            <div className="board-market-actions">
                                                <span className="yn-pill yes">
                                                    Yes {odds.yesCents.toString()}¢
                                                </span>
                                                <span className="yn-pill no">
                                                    No {odds.noCents.toString()}¢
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
                                        </div>
                                    );
                                })}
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
                                    <span className="score-bug" key={scoreText}>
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
                                <div className="match-bento">
                                    <div className="bento-col-events">
                                        {stats !== null ? (
                                            <MatchEvents
                                                events={stats.events}
                                                homeLabel={match.teamA}
                                                awayLabel={match.teamB}
                                                clockMinute={parseClockMinute(match)}
                                            />
                                        ) : loadingStatsMatchId === match.id ? (
                                            <div className="bento-telemetry-list" aria-label="Loading live events">
                                                <div className="glass-skeleton sk-row sm" />
                                                <div className="glass-skeleton sk-row" />
                                                <div className="glass-skeleton sk-row" />
                                            </div>
                                        ) : (
                                            <div className="bento-telemetry-list">
                                                <div className="bento-subhead">Fixture telemetry</div>
                                                <div className="drawer-kv">
                                                    <span className="k">Matchup</span>
                                                    <span className="v">
                                                        {match.teamA} vs {match.teamB}
                                                    </span>
                                                </div>
                                                <div className="drawer-kv">
                                                    <span className="k">Competition</span>
                                                    <span className="v">{match.competition}</span>
                                                </div>
                                                <div className="drawer-kv">
                                                    <span className="k">Status</span>
                                                    <span className="v">{statusText(match)}</span>
                                                </div>
                                                <div className="drawer-kv">
                                                    <span className="k">Markets</span>
                                                    <span className="v">{markets.length}</span>
                                                </div>
                                                <p className="xg-caption">
                                                    ESPN live fixture feed paired with Polymarket Gamma odds.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                    <div className="bento-col-core">
                                        {stats !== null ? (
                                            <MatchStatsCore
                                                stats={stats}
                                                homeLabel={match.teamA}
                                                awayLabel={match.teamB}
                                                liveOnly
                                            />
                                        ) : loadingStatsMatchId === match.id ? (
                                            <div className="bento-core-inner" aria-label="Loading live stats">
                                                <div className="glass-skeleton sk-row lg" />
                                                <div className="glass-skeleton sk-row" />
                                                <div className="glass-skeleton sk-row sm" />
                                            </div>
                                        ) : (
                                            <div className="bento-core-inner">
                                                {impliedBlock}
                                                {markets.length > 0 ? (
                                                    <div className="diverging-stats">
                                                        {markets.map((market) => {
                                                            const odds = yesNoFromScaled(
                                                                market.entryPriceScaled,
                                                            );
                                                            const noPct = 100n - odds.yesPct;
                                                            return (
                                                                <div
                                                                    className="diverging-stat-row"
                                                                    key={`div-${market.marketId}`}
                                                                >
                                                                    <span className="stat-value home">
                                                                        {odds.yesPct.toString()}%
                                                                    </span>
                                                                    <div className="diverging-center">
                                                                        <span
                                                                            className="stat-label"
                                                                            title={market.question}
                                                                        >
                                                                            {market.question}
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
                                                ) : (
                                                    <div className="bento-empty">
                                                        No active Polymarket soccer market matched for this fixture.
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="bento-col-market">
                                        {impliedBlock}
                                        <div className="expanded-positions-head">
                                            Polymarket markets ({markets.length})
                                        </div>
                                        {marketsList}
                                        <SeasonMatrix
                                            season={stats?.season}
                                            homeLabel={match.teamA}
                                            awayLabel={match.teamB}
                                            liveOnly
                                        />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {impliedBlock}
                                    {marketsList}
                                </>
                            )}
                        </section>
                    );
                })}
            </div>
        </>
    );
}

export function LiveSoccerBoard({
    dateKey,
    onDateChange,
    ...rest
}: LiveSoccerBoardProps) {
    const today = todayDateKey();
    return (
        <>
            <div className="date-bar" role="group" aria-label="Select board date">
                <button
                    type="button"
                    className="btn-glass"
                    aria-label="Previous day"
                    onClick={() => onDateChange(shiftDateKey(dateKey, -1))}
                >
                    ‹
                </button>
                <input
                    type="date"
                    className="date-input"
                    aria-label="Board date"
                    value={dateKey}
                    onChange={(e) => {
                        if (e.target.value) onDateChange(e.target.value);
                    }}
                />
                <button
                    type="button"
                    className="btn-glass"
                    aria-label="Next day"
                    onClick={() => onDateChange(shiftDateKey(dateKey, 1))}
                >
                    ›
                </button>
                <button
                    type="button"
                    className="btn-glass"
                    disabled={dateKey === today}
                    onClick={() => onDateChange(today)}
                >
                    Today
                </button>
                <span className="date-note">
                    {dateKey === today
                        ? "Today"
                        : dateKey < today
                          ? "Past date"
                          : "Upcoming"}
                </span>
            </div>
            <LiveSoccerBoardBody {...rest} />
        </>
    );
}
