import { formatScaledXg } from "../data/statsSource";
import type { MatchStats } from "../data/statsSource";
import XgChart from "./XgChart";

interface MatchStoryProps {
    stats: MatchStats | null;
    homeLabel: string;
    awayLabel: string;
}

/**
 * Display geometry only: home share of two plain counts as CSS width
 * percentages for the stat bar. Stat values themselves stay plain numbers.
 */
function countSharePct(home: number, away: number): { home: number; away: number } {
    const total = home + away;
    if (total === 0) {
        return { home: 0, away: 0 };
    }
    return { home: (home / total) * 100, away: (away / total) * 100 };
}

/**
 * Display geometry only: parses the scaled xG strings with BigInt for the
 * ratio, then converts once at the end into CSS width percentages. The xG
 * values shown to the user stay on formatScaledXg.
 */
function xgSharePct(homeScaled: string, awayScaled: string): { home: number; away: number } {
    const home = BigInt(homeScaled);
    const away = BigInt(awayScaled);
    const total = home + away;
    if (total === 0n) {
        return { home: 0, away: 0 };
    }
    return {
        home: Number((home * 10000n) / total) / 100,
        away: Number((away * 10000n) / total) / 100,
    };
}

export function MatchStory({ stats, homeLabel, awayLabel }: MatchStoryProps) {
    if (stats === null) {
        return (
            <div className="match-story">
                <p className="xg-caption">No stats for this match yet.</p>
            </div>
        );
    }

    const { home, away } = stats;

    const homePossession = `${BigInt(home.possessionScaled) / 100n}%`;
    const awayPossession = `${BigInt(away.possessionScaled) / 100n}%`;
    // Display geometry only: converts scaled possession (10000 = 100%) into CSS
    // bar width percentages. The percent strings above stay on BigInt division.
    const homePossessionWidth = Number(BigInt(home.possessionScaled)) / 100;
    const awayPossessionWidth = Number(BigInt(away.possessionScaled)) / 100;

    const shotsShare = countSharePct(home.shots, away.shots);
    const onTargetShare = countSharePct(home.shotsOnTarget, away.shotsOnTarget);
    const cornersShare = countSharePct(home.corners, away.corners);
    const foulsShare = countSharePct(home.fouls, away.fouls);
    const xgShare = xgSharePct(home.xgScaled, away.xgScaled);

    return (
        <div className="match-story">
            <XgChart
                seriesA={stats.xgSeries.A}
                seriesB={stats.xgSeries.B}
                events={stats.events}
                homeLabel={homeLabel}
                awayLabel={awayLabel}
                sourceLabel={stats.sourceLabel}
            />
            <div className="match-story-stats">
                <div className="stat-row" key="possession">
                    <span className="stat-label">Possession</span>
                    <span className="stat-value">{homePossession}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${homePossessionWidth}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${awayPossessionWidth}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{awayPossession}</span>
                </div>
                <div className="stat-row" key="shots">
                    <span className="stat-label">Shots</span>
                    <span className="stat-value">{String(home.shots)}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${shotsShare.home}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${shotsShare.away}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{String(away.shots)}</span>
                </div>
                <div className="stat-row" key="on-target">
                    <span className="stat-label">On target</span>
                    <span className="stat-value">{String(home.shotsOnTarget)}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${onTargetShare.home}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${onTargetShare.away}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{String(away.shotsOnTarget)}</span>
                </div>
                <div className="stat-row" key="corners">
                    <span className="stat-label">Corners</span>
                    <span className="stat-value">{String(home.corners)}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${cornersShare.home}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${cornersShare.away}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{String(away.corners)}</span>
                </div>
                <div className="stat-row" key="fouls">
                    <span className="stat-label">Fouls</span>
                    <span className="stat-value">{String(home.fouls)}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${foulsShare.home}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${foulsShare.away}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{String(away.fouls)}</span>
                </div>
                <div className="stat-row" key="expected-goals">
                    <span className="stat-label">Expected goals</span>
                    <span className="stat-value">{formatScaledXg(home.xgScaled)}</span>
                    <div className="stat-bar">
                        <div className="stat-bar-track">
                            <div
                                className="stat-bar-home"
                                style={{ width: `${xgShare.home}%` }}
                            />
                            <div
                                className="stat-bar-away"
                                style={{ width: `${xgShare.away}%` }}
                            />
                        </div>
                    </div>
                    <span className="stat-value">{formatScaledXg(away.xgScaled)}</span>
                </div>
            </div>
        </div>
    );
}
