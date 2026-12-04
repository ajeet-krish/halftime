import type { LiveSoccerFixture } from "../data/espnBoard";
import type { Match } from "../data/source";

interface LiveSoccerBoardProps {
    fixtures: LiveSoccerFixture[];
    loading: boolean;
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

/** Scaled integer price (10000 = 100%) as an integer percent label, BigInt only. */
function impliedPct(scaled: string): string {
    return `${(BigInt(scaled) / 100n).toString()}%`;
}

/**
 * Live Soccer Board: pairs today's ESPN soccer matches with live Polymarket
 * Gamma odds and direct event deep links in the same 2-column HUD grid.
 */
export function LiveSoccerBoard({ fixtures, loading }: LiveSoccerBoardProps) {
    if (loading && fixtures.length === 0) {
        return (
            <div className="empty-state">
                Loading today&apos;s live soccer scoreboard and Polymarket odds...
            </div>
        );
    }

    if (fixtures.length === 0) {
        return (
            <div className="empty-state">
                No ESPN soccer matches returned for today&apos;s board right now.
            </div>
        );
    }

    return (
        <div className="match-grid" aria-label="Today's live soccer board">
            {fixtures.map(({ match, markets }) => {
                const scoreText =
                    match.score !== null
                        ? `${match.score.a}-${match.score.b}`
                        : "vs";

                return (
                    <section
                        className="match-card"
                        key={match.id}
                        aria-label={`${match.teamA} versus ${match.teamB}`}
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

                        {markets.length > 0 ? (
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
                                            >
                                                Polymarket ↗
                                            </a>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="board-no-markets">
                                No active Polymarket soccer market matched for this fixture.
                            </p>
                        )}
                    </section>
                );
            })}
        </div>
    );
}
