import { formatScaledXg } from "../data/statsSource";
import type { MatchStats, SeasonTeamStats } from "../data/statsSource";
import XgChart from "./XgChart";
import { MatchEvents } from "./MatchEvents";

interface MatchStoryProps {
    stats: MatchStats | null;
    homeLabel: string;
    awayLabel: string;
    /** Current replay clock minute; events at or before it are shown. */
    clockMinute: number | null;
}

function countSharePct(home: number, away: number): { home: number; away: number } {
    const total = home + away;
    if (total === 0) {
        return { home: 50, away: 50 };
    }
    return { home: (home / total) * 100, away: (away / total) * 100 };
}

function xgSharePct(homeScaled: string, awayScaled: string): { home: number; away: number } {
    const home = BigInt(homeScaled);
    const away = BigInt(awayScaled);
    const total = home + away;
    if (total === 0n) {
        return { home: 50, away: 50 };
    }
    return {
        home: Number((home * 10000n) / total) / 100,
        away: Number((away * 10000n) / total) / 100,
    };
}

function renderForm(form: string) {
    return Array.from(form).map((ch, i) => {
        const kind = ch === "W" ? "win" : ch === "D" ? "draw" : "loss";
        return (
            <span key={i} className={`form-cell ${kind}`}>
                {ch}
            </span>
        );
    });
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

interface DivergingRowProps {
    label: string;
    homeValue: string;
    awayValue: string;
    homePct: number;
    awayPct: number;
}

function DivergingStatRow({
    label,
    homeValue,
    awayValue,
    homePct,
    awayPct,
}: DivergingRowProps) {
    return (
        <div className="diverging-stat-row">
            <span className="stat-value home">{homeValue}</span>
            <div className="diverging-center">
                <span className="stat-label">{label}</span>
                <div className="diverging-track" aria-hidden="true">
                    <div className="diverging-half left">
                        <div
                            className="diverging-fill home"
                            style={{ width: `${Math.min(100, Math.max(4, homePct))}%` }}
                        />
                    </div>
                    <div className="diverging-half right">
                        <div
                            className="diverging-fill away"
                            style={{ width: `${Math.min(100, Math.max(4, awayPct))}%` }}
                        />
                    </div>
                </div>
            </div>
            <span className="stat-value away">{awayValue}</span>
        </div>
    );
}

/**
 * Center column of the 3-Column Bento Telemetry Grid:
 * Opta/FotMob cumulative xG chart + derived momentum strip +
 * Offside Stats diverging center-out comparison bars.
 */
export function MatchStatsCore({
    stats,
    homeLabel,
    awayLabel,
    liveOnly = false,
}: Omit<MatchStoryProps, "clockMinute"> & { liveOnly?: boolean }) {
    if (stats === null) {
        return (
            <div className="bento-empty">
                No match telemetry available for this fixture yet.
            </div>
        );
    }

    const { home, away } = stats;
    const homePossScaled = BigInt(home.possessionScaled);
    const awayPossScaled = BigInt(away.possessionScaled);
    const hasPossession = homePossScaled + awayPossScaled > 0n;
    const homePossession = `${homePossScaled / 100n}%`;
    const awayPossession = `${awayPossScaled / 100n}%`;
    const homePossessionWidth = Number(homePossScaled) / 100;
    const awayPossessionWidth = Number(awayPossScaled) / 100;

    const shotsShare = countSharePct(home.shots, away.shots);
    const onTargetShare = countSharePct(home.shotsOnTarget, away.shotsOnTarget);
    const cornersShare = countSharePct(home.corners, away.corners);
    const foulsShare = countSharePct(home.fouls, away.fouls);
    const xgShare = xgSharePct(home.xgScaled, away.xgScaled);

    if (liveOnly) {
        const hasShots = home.shots + away.shots > 0;
        const hasOnTarget = home.shotsOnTarget + away.shotsOnTarget > 0;
        const hasCorners = home.corners + away.corners > 0;
        const hasFouls = home.fouls + away.fouls > 0;
        const hasAnyStat =
            hasPossession || hasShots || hasOnTarget || hasCorners || hasFouls;

        return (
            <div className="bento-core-inner">
                {hasAnyStat ? (
                    <>
                        <div className="live-kpi-strip">
                            {hasPossession && (
                                <div className="live-kpi-card">
                                    <span className="live-kpi-label">Possession</span>
                                    <div className="live-kpi-vals">
                                        <span className="home">
                                            {abbr(homeLabel)} {homePossession}
                                        </span>
                                        <span className="away">
                                            {abbr(awayLabel)} {awayPossession}
                                        </span>
                                    </div>
                                </div>
                            )}
                            {hasShots && (
                                <div className="live-kpi-card">
                                    <span className="live-kpi-label">Shots (On Target)</span>
                                    <div className="live-kpi-vals">
                                        <span className="home">
                                            {home.shots} ({home.shotsOnTarget})
                                        </span>
                                        <span className="away">
                                            {away.shots} ({away.shotsOnTarget})
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="diverging-stats">
                            {hasPossession && (
                                <DivergingStatRow
                                    label="Possession"
                                    homeValue={homePossession}
                                    awayValue={awayPossession}
                                    homePct={homePossessionWidth}
                                    awayPct={awayPossessionWidth}
                                />
                            )}
                            {hasShots && (
                                <DivergingStatRow
                                    label="Shots"
                                    homeValue={String(home.shots)}
                                    awayValue={String(away.shots)}
                                    homePct={shotsShare.home}
                                    awayPct={shotsShare.away}
                                />
                            )}
                            {hasOnTarget && (
                                <DivergingStatRow
                                    label="On target"
                                    homeValue={String(home.shotsOnTarget)}
                                    awayValue={String(away.shotsOnTarget)}
                                    homePct={onTargetShare.home}
                                    awayPct={onTargetShare.away}
                                />
                            )}
                            {hasCorners && (
                                <DivergingStatRow
                                    label="Corners"
                                    homeValue={String(home.corners)}
                                    awayValue={String(away.corners)}
                                    homePct={cornersShare.home}
                                    awayPct={cornersShare.away}
                                />
                            )}
                            {hasFouls && (
                                <DivergingStatRow
                                    label="Fouls"
                                    homeValue={String(home.fouls)}
                                    awayValue={String(away.fouls)}
                                    homePct={foulsShare.home}
                                    awayPct={foulsShare.away}
                                />
                            )}
                        </div>
                    </>
                ) : (
                    <div className="bento-empty">
                        Waiting for live match stats from ESPN.
                    </div>
                )}
                <p className="xg-caption">ESPN live stats</p>
            </div>
        );
    }

    return (
        <div className="bento-core-inner">
            <XgChart
                seriesA={stats.xgSeries.A}
                seriesB={stats.xgSeries.B}
                events={stats.events}
                homeLabel={homeLabel}
                awayLabel={awayLabel}
                sourceLabel={stats.sourceLabel}
            />
            <div className="diverging-stats">
                <DivergingStatRow
                    label="Expected goals"
                    homeValue={formatScaledXg(home.xgScaled)}
                    awayValue={formatScaledXg(away.xgScaled)}
                    homePct={xgShare.home}
                    awayPct={xgShare.away}
                />
                <DivergingStatRow
                    label="Possession"
                    homeValue={homePossession}
                    awayValue={awayPossession}
                    homePct={homePossessionWidth}
                    awayPct={awayPossessionWidth}
                />
                <DivergingStatRow
                    label="Shots"
                    homeValue={String(home.shots)}
                    awayValue={String(away.shots)}
                    homePct={shotsShare.home}
                    awayPct={shotsShare.away}
                />
                <DivergingStatRow
                    label="On target"
                    homeValue={String(home.shotsOnTarget)}
                    awayValue={String(away.shotsOnTarget)}
                    homePct={onTargetShare.home}
                    awayPct={onTargetShare.away}
                />
                <DivergingStatRow
                    label="Corners"
                    homeValue={String(home.corners)}
                    awayValue={String(away.corners)}
                    homePct={cornersShare.home}
                    awayPct={cornersShare.away}
                />
                <DivergingStatRow
                    label="Fouls"
                    homeValue={String(home.fouls)}
                    awayValue={String(away.fouls)}
                    homePct={foulsShare.home}
                    awayPct={foulsShare.away}
                />
            </div>
        </div>
    );
}

/**
 * Compact 2-Row Team Season Comparison Table (FootyStats / Offside Stats style)
 * for the Right column of the expanded bento.
 */
export function SeasonMatrix({
    season,
    homeLabel,
    awayLabel,
    liveOnly = false,
}: {
    season: { home: SeasonTeamStats; away: SeasonTeamStats } | undefined;
    homeLabel: string;
    awayLabel: string;
    liveOnly?: boolean;
}) {
    if (season === undefined) {
        return null;
    }

    const showGoals =
        !liveOnly ||
        season.home.goalsFor +
            season.home.goalsAgainst +
            season.away.goalsFor +
            season.away.goalsAgainst >
            0;
    const showXg = !liveOnly;
    const showForm =
        !liveOnly ||
        season.home.formLast5 !== "" ||
        season.away.formLast5 !== "";

    const rows = [
        { key: "home", team: abbr(homeLabel), s: season.home, sideClass: "home" },
        { key: "away", team: abbr(awayLabel), s: season.away, sideClass: "away" },
    ];

    return (
        <div className="season-table-wrap">
            <div className="bento-subhead">Season table</div>
            <table className="season-table">
                <thead>
                    <tr>
                        <th scope="col">Team</th>
                        <th scope="col">W-D-L</th>
                        <th scope="col">Pts</th>
                        {showGoals && <th scope="col">GF/GA</th>}
                        {showXg && <th scope="col">xG F/A</th>}
                        {showForm && <th scope="col">Form</th>}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.key}>
                            <td>
                                <span className={`season-team-tag ${r.sideClass}`}>
                                    {r.team}
                                </span>
                            </td>
                            <td className="num">
                                {r.s.wins}-{r.s.draws}-{r.s.losses}
                            </td>
                            <td className="num strong">{r.s.points}</td>
                            {showGoals && (
                                <td className="num">
                                    {r.s.goalsFor}/{r.s.goalsAgainst}
                                </td>
                            )}
                            {showXg && (
                                <td className="num">
                                    {formatScaledXg(r.s.xgForScaled)}/
                                    {formatScaledXg(r.s.xgAgainstScaled)}
                                </td>
                            )}
                            {showForm && (
                                <td className="form-td">{renderForm(r.s.formLast5)}</td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function MatchStory({ stats, homeLabel, awayLabel, clockMinute }: MatchStoryProps) {
    if (stats === null) {
        return (
            <div className="match-story">
                <p className="xg-caption">No stats for this match yet.</p>
            </div>
        );
    }

    return (
        <div className="match-story">
            <MatchStatsCore stats={stats} homeLabel={homeLabel} awayLabel={awayLabel} />
            <div className="match-story-lower">
                <MatchEvents
                    events={stats.events}
                    homeLabel={homeLabel}
                    awayLabel={awayLabel}
                    clockMinute={clockMinute}
                />
                <SeasonMatrix
                    season={stats.season}
                    homeLabel={homeLabel}
                    awayLabel={awayLabel}
                />
            </div>
        </div>
    );
}
