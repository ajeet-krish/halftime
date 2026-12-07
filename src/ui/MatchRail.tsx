import { useCallback, useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { ReactNode } from "react";
import type { GroupingResult } from "../domain/grouping";
import type { Match, Position } from "../data/source";
import type { MatchStats } from "../data/statsSource";
import type { SlateExposure } from "../domain/exposure";
import { parse_scaled, pnl_cents, format_cents_signed } from "../domain/money";
import { MatchStatsCore, SeasonMatrix } from "./MatchStory";
import { MatchEvents } from "./MatchEvents";

interface MatchRailProps {
    /** One group per match that holds positions, plus positions with no match. */
    result: GroupingResult;
    /** Opens the drawer for the selected position. */
    onSelectPosition: (position: Position) => void;
    /** Per match stats feed powering the expanded story panel. */
    statsByMatch?: Record<string, MatchStats | null>;
    /** Slate wide exposure at current marks, rendered above the score strip. */
    exposure?: SlateExposure;
    /** True when search or league filters are active. */
    hasActiveFilters?: boolean;
    /** Clears active search and league filters. */
    onClearFilters?: () => void;
    /** Optional match ID requested by external navigation (e.g. ticker). */
    externalFocusMatchId?: string | null;
    /** Callback once external focus request has been handled. */
    onExternalFocusHandled?: () => void;
}

interface PositionRowProps {
    position: Position;
    onSelectPosition: (position: Position) => void;
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

function renderForm(form: string): ReactNode {
    return form.split("").map((ch, index) => (
        <span
            className={"form-cell " + (ch === "W" ? "win" : ch === "D" ? "draw" : "loss")}
            key={index}
        >
            {ch}
        </span>
    ));
}

function pct(scaled: string): string {
    return `${(BigInt(scaled) / 100n).toString()}%`;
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

function kickoffLabel(kickoffTs: number): string {
    const kickoff = new Date(kickoffTs);
    const hours = kickoff.getHours().toString().padStart(2, "0");
    const minutes = kickoff.getMinutes().toString().padStart(2, "0");
    return `${hours}:${minutes}`;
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

function PositionRow({ position, onSelectPosition }: PositionRowProps) {
    const pnl = positionPnl(position);
    const pnlClass = pnl > 0n ? "pos-pnl pos" : pnl < 0n ? "pos-pnl neg" : "pos-pnl";
    const sideClass = position.side === "YES" ? "pos-side yes" : "pos-side no";

    return (
        <button
            type="button"
            className="position-row"
            onClick={(e) => {
                e.stopPropagation();
                onSelectPosition(position);
            }}
        >
            <span className={sideClass}>{position.side}</span>
            <span className="pos-market">
                {shortMarketLabel(position)}
                <br />
                <span className="pos-sub">{position.venue}</span>
            </span>
            <span className="pos-sub">{dollars(position.sizeCents)}</span>
            <span className={pnlClass} key={pnl.toString()}>
                {format_cents_signed(pnl)}
            </span>
        </button>
    );
}

export function MatchRail({
    result,
    onSelectPosition,
    statsByMatch,
    exposure,
    hasActiveFilters = false,
    onClearFilters,
    externalFocusMatchId,
    onExternalFocusHandled,
}: MatchRailProps) {
    const { groups, unmatched } = result;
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
                        scrollElementBelowHeader(`match-card-${nextId}`, "auto");
                    }
                });
            } else {
                setExpandedMatchId(nextId);
                if (shouldScroll && nextId !== null) {
                    window.requestAnimationFrame(() => {
                        scrollElementBelowHeader(
                            `match-card-${nextId}`,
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
                scrollElementBelowHeader(`match-card-${matchId}`, "smooth");
            }
        },
        [expandedMatchId, setExpandedWithTransition, scrollElementBelowHeader],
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

    if (groups.length === 0 && unmatched.length === 0 && result.tournamentGroups.length === 0) {
        if (hasActiveFilters && onClearFilters) {
            return (
                <div className="empty-state-card">
                    <span>No matches or positions match your current search or filter.</span>
                    <button type="button" className="btn-glass" onClick={onClearFilters}>
                        Clear filters
                    </button>
                </div>
            );
        }
        return <div className="empty-state-card">No open positions on this slate.</div>;
    }

    return (
        <>
            {exposure !== undefined && (
                <div className="slate-exposure" aria-label="Slate exposure">
                    <span className="exp-label">Exposure</span>
                    <span className="exp-total">{dollars(exposure.totalCents)}</span>
                    <span className="exp-side">YES {dollars(exposure.yesCents)}</span>
                    <span className="exp-side">NO {dollars(exposure.noCents)}</span>
                </div>
            )}
            {groups.length > 0 && (
                <div className="score-strip" role="list" aria-label="Live scores">
                    {groups.map(({ match }) => (
                        <button
                            type="button"
                            className={`score-chip${match.status === "LIVE" ? " is-live" : ""}${expandedMatchId === match.id ? " is-selected" : ""}`}
                            role="listitem"
                            key={match.id}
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
            )}

            <div className="match-grid">
                {groups.map((group) => {
                    const { match, positions } = group;
                    const sum = groupPnl(positions);
                    const sumClass =
                        sum > 0n ? "match-pnl pos" : sum < 0n ? "match-pnl neg" : "match-pnl";
                    const scoreText =
                        match.score !== null
                            ? `${match.score.a}-${match.score.b}`
                            : "vs";
                    const bucket = exposure?.buckets.find((b) => b.key === match.id);
                    const stats = (statsByMatch ?? {})[match.id] ?? null;
                    const isExpanded = expandedMatchId === match.id;
                    const cardStyle = {
                        viewTransitionName: `match-card-${match.id}`,
                    } as CSSProperties;

                    const anchor: Position | undefined = positions[0];
                    const impliedBlock =
                        anchor !== undefined
                            ? (() => {
                                  const mark = parse_scaled(anchor.markPriceScaled);
                                  const impliedYesScaled =
                                      anchor.side === "YES" ? mark : 10000n - mark;
                                  const impliedYesPct = impliedYesScaled / 100n;
                                  const impliedNoPct = 100n - impliedYesPct;
                                  const yesWidth = Number(impliedYesScaled) / 100;
                                  return (
                                      <div
                                          className="implied-row"
                                          title="Implied probability from market price, not a prediction"
                                      >
                                          <span className="implied-label">Implied</span>
                                          <div className="implied-bar">
                                              <div
                                                  className="implied-yes"
                                                  style={{ width: `${yesWidth}%` }}
                                              />
                                              <div
                                                  className="implied-no"
                                                  style={{ width: `${100 - yesWidth}%` }}
                                              />
                                          </div>
                                          <span className="implied-pct">
                                              {impliedYesPct.toString()}% / {impliedNoPct.toString()}%
                                          </span>
                                      </div>
                                  );
                              })()
                            : null;

                    const formBlock = stats?.season ? (
                        <div className="form-row" aria-label="Last five results">
                            <span className="form-team">{abbr(match.teamA)}</span>
                            <span className="form-cells">
                                {renderForm(stats.season.home.formLast5)}
                            </span>
                            <span className="form-team form-away">{abbr(match.teamB)}</span>
                            <span className="form-cells">
                                {renderForm(stats.season.away.formLast5)}
                            </span>
                        </div>
                    ) : null;

                    const linesBlock = stats?.lines ? (
                        <div className="market-board" title="Venue prices, not predictions">
                            <span className="mb-label">Lines</span>
                            <span className="mb-cell">
                                <span className="mb-key">H</span>
                                {pct(stats.lines.moneyline.home)}
                            </span>
                            <span className="mb-cell">
                                <span className="mb-key">D</span>
                                {pct(stats.lines.moneyline.draw)}
                            </span>
                            <span className="mb-cell">
                                <span className="mb-key">A</span>
                                {pct(stats.lines.moneyline.away)}
                            </span>
                            <span className="mb-cell">
                                <span className="mb-key">O/U {stats.lines.total.line}</span>
                                {pct(stats.lines.total.over)} / {pct(stats.lines.total.under)}
                            </span>
                        </div>
                    ) : null;

                    const positionRows = positions.map((position, index) => (
                        <PositionRow
                            key={`${position.marketId}:${index}`}
                            position={position}
                            onSelectPosition={onSelectPosition}
                        />
                    ));

                    return (
                        <section
                            id={`match-card-${match.id}`}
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
                                    <span className={sumClass} key={sum.toString()}>
                                        {format_cents_signed(sum)}
                                    </span>
                                    {bucket !== undefined && (
                                        <span
                                            className="pos-sub"
                                            title="Money at risk on this match at current marks"
                                        >
                                            {dollars(bucket.exposureCents)}
                                        </span>
                                    )}
                                </div>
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
                                        ) : (
                                            <div className="bento-empty">
                                                No match events recorded yet.
                                            </div>
                                        )}
                                    </div>
                                    <div className="bento-col-core">
                                        <MatchStatsCore
                                            stats={stats}
                                            homeLabel={match.teamA}
                                            awayLabel={match.teamB}
                                        />
                                    </div>
                                    <div className="bento-col-market">
                                        {impliedBlock}
                                        {linesBlock}
                                        <div className="expanded-positions-head">
                                            Held positions ({positions.length})
                                        </div>
                                        {positionRows}
                                        <SeasonMatrix
                                            season={stats?.season}
                                            homeLabel={match.teamA}
                                            awayLabel={match.teamB}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {impliedBlock}
                                    {formBlock}
                                    {linesBlock}
                                    {positionRows}
                                </>
                            )}
                        </section>
                    );
                })}
            </div>

            {unmatched.length > 0 && (
                <section
                    className="match-card unmatched-section glow-surface"
                    onPointerMove={handleCardPointerMove}
                >
                    <div className="unmatched-label">Unmatched positions</div>
                    {unmatched.map((position, index) => (
                        <PositionRow
                            key={`${position.marketId}:${index}`}
                            position={position}
                            onSelectPosition={onSelectPosition}
                        />
                    ))}
                </section>
            )}
        </>
    );
}

export default MatchRail;
