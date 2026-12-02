import { useState } from "react";
import type { GroupingResult } from "../domain/grouping";
import type { Match, Position } from "../data/source";
import type { MatchStats } from "../data/statsSource";
import type { SlateExposure } from "../domain/exposure";
import { parse_scaled, pnl_cents, format_cents_signed } from "../domain/money";
import { MatchStory } from "./MatchStory";

interface MatchRailProps {
    /** One group per match that holds positions, plus positions with no match. */
    result: GroupingResult;
    /** Opens the drawer for the selected position. */
    onSelectPosition: (position: Position) => void;
    /** Per match stats feed powering the expanded story panel. */
    statsByMatch?: Record<string, MatchStats | null>;
    /** Slate wide exposure at current marks, rendered above the score strip. */
    exposure?: SlateExposure;
}

interface PositionRowProps {
    position: Position;
    onSelectPosition: (position: Position) => void;
}

/** First three characters of a team name, uppercased ("Arsenal" to "ARS"). */
function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

/** Human readable market label: "mkt-ars-che-1" to "ars che 1". */
function shortMarketLabel(position: Position): string {
    return position.marketId.replace(/^mkt-/, "").replace(/-/g, " ");
}

/** Integer cents as "$X.XX" using bigint math only. */
function dollars(cents: bigint): string {
    const negative = cents < 0n;
    const magnitude = negative ? -cents : cents;
    const whole = magnitude / 100n;
    const frac = magnitude % 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    return `${negative ? "-" : ""}$${whole.toString()}.${fracStr}`;
}

/** Kickoff rendered as local "HH:MM" time. */
function kickoffLabel(kickoffTs: number): string {
    const kickoff = new Date(kickoffTs);
    const hours = kickoff.getHours().toString().padStart(2, "0");
    const minutes = kickoff.getMinutes().toString().padStart(2, "0");
    return `${hours}:${minutes}`;
}

/** Non live status text: the score clock when a score exists, else kickoff time. */
function statusText(match: Match): string {
    if (match.score !== null) {
        return match.score.clockLabel;
    }
    return kickoffLabel(match.kickoffTs);
}

/** Unrealized PnL for one position, in integer cents. */
function positionPnl(position: Position): bigint {
    return pnl_cents(
        parse_scaled(position.entryPriceScaled),
        parse_scaled(position.markPriceScaled),
        position.sizeCents
    );
}

/** Summed unrealized PnL across a list of positions, in integer cents. */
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
            onClick={() => onSelectPosition(position)}
        >
            <span className={sideClass}>{position.side}</span>
            <span className="pos-market">
                {shortMarketLabel(position)}
                <br />
                <span className="pos-sub">{position.venue}</span>
            </span>
            <span className="pos-sub">{dollars(position.sizeCents)} size</span>
            <span className={pnlClass}>{format_cents_signed(pnl)}</span>
        </button>
    );
}

/**
 * Cockpit rail: a live score strip, one card per match with its positions as
 * nested rows, then the unmatched bucket. Empty slate renders a single notice.
 */
export function MatchRail({
    result,
    onSelectPosition,
    statsByMatch,
    exposure,
}: MatchRailProps) {
    const { groups, unmatched } = result;
    const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

    if (groups.length === 0 && unmatched.length === 0 && result.tournamentGroups.length === 0) {
        return <div className="empty-state">No open positions on this slate.</div>;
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
                        <div className="score-chip" role="listitem" key={match.id}>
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
                        </div>
                    ))}
                </div>
            )}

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

                return (
                    <section
                        className="match-card"
                        key={match.id}
                        aria-label={`${match.teamA} versus ${match.teamB}`}
                    >
                        <div className="match-header">
                            <div className="match-teams">
                                <span className="team-abbr">{abbr(match.teamA)}</span>
                                <span className="score-bug">{scoreText}</span>
                                <span className="team-abbr">{abbr(match.teamB)}</span>
                            </div>
                            <div className="match-meta">
                                <span className="competition">{match.competition}</span>
                                {match.status === "LIVE" && match.score !== null ? (
                                    <span className="live-pill">{match.score.clockLabel}</span>
                                ) : (
                                    <span>{statusText(match)}</span>
                                )}
                                <span className={sumClass}>{format_cents_signed(sum)}</span>
                                {bucket !== undefined && (
                                    <span
                                        className="pos-sub"
                                        title="Money at risk on this match at current marks"
                                    >
                                        {dollars(bucket.exposureCents)} exp
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="match-story-toggle"
                                    aria-expanded={expandedMatchId === match.id}
                                    onClick={() =>
                                        setExpandedMatchId(
                                            expandedMatchId === match.id ? null : match.id
                                        )
                                    }
                                >
                                    {expandedMatchId === match.id ? "Hide stats" : "Match stats"}
                                </button>
                            </div>
                        </div>
                        {(() => {
                            const anchor: Position | undefined = positions[0];
                            if (anchor === undefined) return null;
                            const mark = parse_scaled(anchor.markPriceScaled);
                            const impliedYesScaled = anchor.side === "YES" ? mark : 10000n - mark;
                            const impliedYesPct = impliedYesScaled / 100n;
                            const impliedNoPct = 100n - impliedYesPct;
                            // Number(BigInt) to a CSS percentage is display geometry only.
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
                        })()}
                        {positions.map((position, index) => (
                            <PositionRow
                                key={`${position.marketId}:${index}`}
                                position={position}
                                onSelectPosition={onSelectPosition}
                            />
                        ))}
                        {expandedMatchId === match.id && (
                            <MatchStory
                                stats={(statsByMatch ?? {})[match.id] ?? null}
                                homeLabel={match.teamA}
                                awayLabel={match.teamB}
                            />
                        )}
                    </section>
                );
            })}

            {unmatched.length > 0 && (
                <section className="match-card unmatched-section">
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
