import { formatScaledXg } from "../data/statsSource";
import type { XgEvent, XgPoint } from "../data/statsSource";

interface XgChartProps {
    seriesA: XgPoint[];
    seriesB: XgPoint[];
    /** Match events; the chart renders only GOAL, CHANCE, and PERIOD kinds. */
    events: XgEvent[];
    homeLabel: string;
    awayLabel: string;
    sourceLabel: string;
}

const VIEW_W = 640;
const VIEW_H = 280;
const MARGIN_LEFT = 44;
const MARGIN_RIGHT = 16;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 36;

const PLOT_LEFT = MARGIN_LEFT;
const PLOT_RIGHT = VIEW_W - MARGIN_RIGHT;
const PLOT_TOP = MARGIN_TOP;
const PLOT_BOTTOM = VIEW_H - MARGIN_BOTTOM;
const PLOT_W = PLOT_RIGHT - PLOT_LEFT;
const PLOT_H = PLOT_BOTTOM - PLOT_TOP;

const COLOR_A = "#B8FF3C";
const COLOR_B = "#2CE0FF";
const COLOR_GRID = "#1E2A33";
const COLOR_PERIOD = "rgba(255, 92, 26, 0.45)";
const COLOR_PERIOD_TEXT = "#FF8A4C";
const COLOR_AXIS_TEXT = "#8A97A3";
const COLOR_RING = "#F2F5F0";

const X_TICKS: readonly number[] = [0, 15, 30, 45, 60, 75, 90];

/**
 * Y-axis tick steps in scaled units (10000 = 1.0). The axis spans exactly
 * 4 of these steps, so every tick label lands on a clean decimal.
 */
const Y_TICK_STEP_LADDER: readonly bigint[] = [
    500n, 1000n, 2000n, 2500n, 3000n, 4000n, 5000n, 7500n,
    10000n, 15000n, 20000n, 25000n, 50000n, 100000n,
];

/**
 * Display geometry only: converts a KNOWN integer scaled string (10000 = 1.0)
 * into a number for pixel coordinates in this chart. This is not money math;
 * money and stat values stay on bigint integer parsing and formatScaledXg.
 */
function scaledToNumberForPixels(scaled: string): number {
    return Number(BigInt(scaled));
}

function px(value: number): number {
    return Math.round(value * 100) / 100;
}

function sortedByMinute(series: XgPoint[]): XgPoint[] {
    return [...series].sort((a, b) => a.minute - b.minute);
}

function lastMinute(series: XgPoint[]): number {
    let max = 0;
    for (const point of series) {
        if (point.minute > max) {
            max = point.minute;
        }
    }
    return max;
}

function finalScaled(series: XgPoint[]): string {
    let best: XgPoint | null = null;
    for (const point of series) {
        if (best === null || point.minute >= best.minute) {
            best = point;
        }
    }
    return best === null ? "0" : best.valueScaled;
}

/** Cumulative scaled value of a team at a given minute: last point at or before it. */
function cumulativeScaledAt(series: XgPoint[], minute: number): string {
    let best: XgPoint | null = null;
    for (const point of series) {
        if (point.minute > minute) {
            continue;
        }
        if (best === null || point.minute >= best.minute) {
            best = point;
        }
    }
    return best === null ? "0" : best.valueScaled;
}

/** Picks the y axis top as 4 tick steps that cover the largest final xG value. */
function yMaxScaledFor(maxFinalScaled: bigint): bigint {
    const step = Y_TICK_STEP_LADDER.find((candidate) => 4n * candidate >= maxFinalScaled);
    if (step !== undefined) {
        return 4n * step;
    }
    const perStep = (maxFinalScaled + 3n) / 4n;
    const roundedUp = ((perStep + 999n) / 1000n) * 1000n;
    return 4n * roundedUp;
}

export default function XgChart({
    seriesA,
    seriesB,
    events,
    homeLabel,
    awayLabel,
    sourceLabel,
}: XgChartProps) {
    const sortedA = sortedByMinute(seriesA);
    const sortedB = sortedByMinute(seriesB);
    const chartEvents = events.filter(
        (e) => e.kind === "GOAL" || e.kind === "CHANCE" || e.kind === "PERIOD",
    );
    const isEmpty = seriesA.length === 0 && seriesB.length === 0;

    const xMax = Math.max(90, lastMinute(sortedA), lastMinute(sortedB));

    const finalA = finalScaled(sortedA);
    const finalB = finalScaled(sortedB);
    const maxFinalScaled = BigInt(finalA) >= BigInt(finalB) ? BigInt(finalA) : BigInt(finalB);
    const yMaxScaled = yMaxScaledFor(maxFinalScaled);
    const yMaxPx = scaledToNumberForPixels(yMaxScaled.toString());

    const xOf = (minute: number): number => PLOT_LEFT + (minute / xMax) * PLOT_W;
    const yOfScaled = (scaled: number): number => PLOT_BOTTOM - (scaled / yMaxPx) * PLOT_H;
    const yOf = (scaled: string): number => yOfScaled(scaledToNumberForPixels(scaled));

    const yTicks: { label: string; y: number }[] = [];
    for (let i = 0; i <= 4; i++) {
        const tickScaled = (yMaxScaled * BigInt(i)) / 4n;
        yTicks.push({
            label: formatScaledXg(tickScaled.toString()),
            y: px(yOfScaled(Number(tickScaled))),
        });
    }

    const stepPoints = (series: XgPoint[]): string => {
        if (series.length === 0) {
            return "";
        }
        const coords: number[] = [px(xOf(0)), px(yOf("0"))];
        let prevScaled = "0";
        for (const point of series) {
            const x = px(xOf(point.minute));
            coords.push(x, px(yOf(prevScaled)));
            coords.push(x, px(yOf(point.valueScaled)));
            prevScaled = point.valueScaled;
        }
        return coords.join(" ");
    };

    const pointsA = stepPoints(sortedA);
    const pointsB = stepPoints(sortedB);

    return (
        <figure className="xg-chart">
            <figcaption className="xg-title">Cumulative expected goals</figcaption>
            {isEmpty ? (
                <p className="xg-caption">No xG data for this match.</p>
            ) : (
                <svg
                    viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                    width="100%"
                    role="img"
                    aria-label={`Cumulative expected goals: ${homeLabel} versus ${awayLabel}, ${sourceLabel}`}
                >
                    <line
                        x1={PLOT_LEFT}
                        y1={PLOT_TOP}
                        x2={PLOT_LEFT}
                        y2={PLOT_BOTTOM}
                        stroke={COLOR_GRID}
                        strokeWidth={1}
                    />
                    <line
                        x1={PLOT_LEFT}
                        y1={PLOT_BOTTOM}
                        x2={PLOT_RIGHT}
                        y2={PLOT_BOTTOM}
                        stroke={COLOR_GRID}
                        strokeWidth={1}
                    />
                    {yTicks.slice(1).map((tick) => (
                        <line
                            key={`grid-${tick.label}`}
                            x1={PLOT_LEFT}
                            y1={tick.y}
                            x2={PLOT_RIGHT}
                            y2={tick.y}
                            stroke={COLOR_GRID}
                            strokeWidth={1}
                            strokeDasharray="2 4"
                        />
                    ))}
                    {yTicks.map((tick) => (
                        <text
                            key={`ytick-${tick.label}`}
                            x={PLOT_LEFT - 6}
                            y={tick.y}
                            fontSize={10}
                            fill={COLOR_AXIS_TEXT}
                            textAnchor="end"
                            dominantBaseline="middle"
                        >
                            {tick.label}
                        </text>
                    ))}
                    {X_TICKS.map((tick) => {
                        const x = px(xOf(tick));
                        return (
                            <g key={`xtick-${tick}`}>
                                <line
                                    x1={x}
                                    y1={PLOT_BOTTOM}
                                    x2={x}
                                    y2={PLOT_BOTTOM + 4}
                                    stroke={COLOR_GRID}
                                    strokeWidth={1}
                                />
                                <text
                                    x={x}
                                    y={PLOT_BOTTOM + 16}
                                    fontSize={10}
                                    fill={COLOR_AXIS_TEXT}
                                    textAnchor="middle"
                                >
                                    {tick === 90 ? "90'" : String(tick)}
                                </text>
                            </g>
                        );
                    })}
                    {chartEvents.map((event, index) => {
                        const x = px(xOf(event.minute));
                        if (event.kind === "PERIOD") {
                            const labelY = PLOT_BOTTOM - 6;
                            return (
                                <g key={`period-${event.minute}-${index}`}>
                                    <line
                                        x1={x}
                                        y1={PLOT_TOP}
                                        x2={x}
                                        y2={PLOT_BOTTOM}
                                        stroke={COLOR_PERIOD}
                                        strokeWidth={1}
                                        strokeDasharray="4 4"
                                    />
                                    <text
                                        x={x}
                                        y={labelY}
                                        fontSize={10}
                                        fill={COLOR_PERIOD_TEXT}
                                        textAnchor="start"
                                        transform={`rotate(-90 ${x} ${labelY})`}
                                    >
                                        {event.label}
                                    </text>
                                </g>
                            );
                        }
                        const series = event.team === "A" ? sortedA : sortedB;
                        const color = event.team === "A" ? COLOR_A : COLOR_B;
                        const y = px(yOf(cumulativeScaledAt(series, event.minute)));
                        if (event.kind === "GOAL") {
                            const labelX = Math.min(
                                Math.max(x, PLOT_LEFT + 14),
                                PLOT_RIGHT - 14,
                            );
                            const labelY = Math.max(y - 12, PLOT_TOP + 10);
                            return (
                                <g key={`goal-${event.minute}-${index}`}>
                                    <circle
                                        cx={x}
                                        cy={y}
                                        r={5}
                                        fill={color}
                                        stroke={COLOR_RING}
                                        strokeWidth={1.5}
                                    />
                                    <text
                                        x={px(labelX)}
                                        y={px(labelY)}
                                        fontSize={10}
                                        fontWeight={600}
                                        fill={color}
                                        textAnchor="middle"
                                    >
                                        {event.label}
                                    </text>
                                </g>
                            );
                        }
                        return (
                            <circle
                                key={`chance-${event.minute}-${index}`}
                                cx={x}
                                cy={y}
                                r={3}
                                fill="none"
                                stroke={color}
                                strokeWidth={1.5}
                            />
                        );
                    })}
                    {pointsA !== "" && (
                        <polyline
                            points={pointsA}
                            fill="none"
                            stroke={COLOR_A}
                            strokeWidth={2.5}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                        />
                    )}
                    {pointsB !== "" && (
                        <polyline
                            points={pointsB}
                            fill="none"
                            stroke={COLOR_B}
                            strokeWidth={2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                        />
                    )}
                </svg>
            )}
            <div className="xg-team-key">
                <span>
                    <span
                        aria-hidden="true"
                        style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            backgroundColor: COLOR_A,
                            marginRight: 6,
                            verticalAlign: "middle",
                        }}
                    />
                    {homeLabel} {formatScaledXg(finalA)}
                </span>
                <span>
                    <span
                        aria-hidden="true"
                        style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            backgroundColor: COLOR_B,
                            marginRight: 6,
                            verticalAlign: "middle",
                        }}
                    />
                    {awayLabel} {formatScaledXg(finalB)}
                </span>
            </div>
            <p className="xg-caption">{sourceLabel}</p>
        </figure>
    );
}
