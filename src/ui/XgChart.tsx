import { useMemo, useState, type MouseEvent } from "react";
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
const VIEW_H = 210;
const MARGIN_LEFT = 42;
const MARGIN_RIGHT = 14;
const MARGIN_TOP = 14;
const MARGIN_BOTTOM = 28;

const PLOT_LEFT = MARGIN_LEFT;
const PLOT_RIGHT = VIEW_W - MARGIN_RIGHT;
const PLOT_TOP = MARGIN_TOP;
const PLOT_BOTTOM = VIEW_H - MARGIN_BOTTOM;
const PLOT_W = PLOT_RIGHT - PLOT_LEFT;
const PLOT_H = PLOT_BOTTOM - PLOT_TOP;

const COLOR_A = "#C8FF00";
const COLOR_B = "#38E8FF";
const COLOR_GRID = "rgba(255, 255, 255, 0.07)";
const COLOR_PERIOD = "rgba(255, 255, 255, 0.14)";
const COLOR_PERIOD_TEXT = "#94A3B8";
const COLOR_AXIS_TEXT = "#94A3B8";
const COLOR_RING = "#F2F5F8";

const X_TICKS: readonly number[] = [0, 15, 30, 45, 60, 75, 90];

const Y_TICK_STEP_LADDER: readonly bigint[] = [
    500n, 1000n, 2000n, 2500n, 3000n, 4000n, 5000n, 7500n,
    10000n, 15000n, 20000n, 25000n, 50000n, 100000n,
];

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

function yMaxScaledFor(maxFinalScaled: bigint): bigint {
    const step = Y_TICK_STEP_LADDER.find((candidate) => 4n * candidate >= maxFinalScaled);
    if (step !== undefined) {
        return 4n * step;
    }
    const perStep = (maxFinalScaled + 3n) / 4n;
    const roundedUp = ((perStep + 999n) / 1000n) * 1000n;
    return 4n * roundedUp;
}

interface MomentumBucket {
    index: number;
    homePct: number;
    awayPct: number;
}

/**
 * Derives 18 five-minute momentum buckets purely from xG step deltas and
 * match events (goals, chances, shots). Zero fabricated data.
 */
function buildMomentumBuckets(
    sortedA: XgPoint[],
    sortedB: XgPoint[],
    events: XgEvent[],
    xMax: number,
): MomentumBucket[] {
    const bucketCount = 18;
    const bucketWidth = Math.max(5, xMax / bucketCount);
    const rawA = new Array<number>(bucketCount).fill(0);
    const rawB = new Array<number>(bucketCount).fill(0);

    const addDeltas = (series: XgPoint[], target: number[]) => {
        let prev = 0n;
        for (const pt of series) {
            const val = BigInt(pt.valueScaled);
            const delta = val > prev ? Number(val - prev) / 100 : 0;
            prev = val;
            if (delta > 0) {
                const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor(pt.minute / bucketWidth)));
                target[idx] += delta;
            }
        }
    };

    addDeltas(sortedA, rawA);
    addDeltas(sortedB, rawB);

    for (const ev of events) {
        if (ev.kind === "PERIOD" || ev.kind === "SUB") continue;
        const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor(ev.minute / bucketWidth)));
        const weight =
            ev.kind === "GOAL" ? 35 : ev.kind === "CHANCE" ? 20 : ev.kind === "SHOT" ? 12 : 4;
        if (ev.team === "A") {
            rawA[idx] += weight;
        } else {
            rawB[idx] += weight;
        }
    }

    let maxPressure = 1;
    for (let i = 0; i < bucketCount; i++) {
        const net = Math.abs(rawA[i] - rawB[i]);
        if (net > maxPressure) maxPressure = net;
    }

    return Array.from({ length: bucketCount }, (_, i) => {
        const diff = rawA[i] - rawB[i];
        const mag = Math.min(100, Math.round((Math.abs(diff) / maxPressure) * 100));
        return {
            index: i,
            homePct: diff > 0 ? mag : 0,
            awayPct: diff < 0 ? mag : 0,
        };
    });
}

export default function XgChart({
    seriesA,
    seriesB,
    events,
    homeLabel,
    awayLabel,
    sourceLabel,
}: XgChartProps) {
    const [hoverMinute, setHoverMinute] = useState<number | null>(null);

    const sortedA = useMemo(() => sortedByMinute(seriesA), [seriesA]);
    const sortedB = useMemo(() => sortedByMinute(seriesB), [seriesB]);
    const chartEvents = useMemo(
        () => events.filter((e) => e.kind === "GOAL" || e.kind === "CHANCE" || e.kind === "PERIOD"),
        [events],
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
        const endX = px(xOf(xMax));
        coords.push(endX, px(yOf(prevScaled)));
        return coords.join(" ");
    };

    const pointsA = stepPoints(sortedA);
    const pointsB = stepPoints(sortedB);

    const areaPoints = (linePoints: string): string => {
        if (linePoints === "") return "";
        return `${px(xOf(0))},${px(PLOT_BOTTOM)} ${linePoints} ${px(xOf(xMax))},${px(PLOT_BOTTOM)}`;
    };

    const momentumBuckets = useMemo(
        () =>
            isEmpty && events.length === 0
                ? []
                : buildMomentumBuckets(sortedA, sortedB, events, xMax),
        [isEmpty, sortedA, sortedB, events, xMax],
    );

    const handleMouseMove = (e: MouseEvent<SVGSVGElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
        const clamped = Math.min(PLOT_RIGHT, Math.max(PLOT_LEFT, svgX));
        const min = Math.round(((clamped - PLOT_LEFT) / PLOT_W) * xMax);
        setHoverMinute(min);
    };

    const hoverA = hoverMinute !== null ? cumulativeScaledAt(sortedA, hoverMinute) : null;
    const hoverB = hoverMinute !== null ? cumulativeScaledAt(sortedB, hoverMinute) : null;
    const nearbyEvent =
        hoverMinute !== null
            ? chartEvents.find(
                  (ev) => ev.kind !== "PERIOD" && Math.abs(ev.minute - hoverMinute) <= 2,
              )
            : undefined;
    const tooltipLeftPct =
        hoverMinute !== null ? Math.min(76, Math.max(6, (hoverMinute / xMax) * 100)) : 0;

    return (
        <figure
            className="xg-chart"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="xg-header">
                <figcaption className="xg-title">Cumulative xG</figcaption>
                <div className="xg-team-key">
                    <span className="xg-key-item">
                        <span className="dot home" aria-hidden="true" />
                        {homeLabel} {formatScaledXg(finalA)}
                    </span>
                    <span className="xg-key-item">
                        <span className="dot away" aria-hidden="true" />
                        {awayLabel} {formatScaledXg(finalB)}
                    </span>
                </div>
            </div>

            {isEmpty ? (
                <>
                    <p className="xg-caption">No xG data for this match.</p>
                    {events.length > 0 && (
                        <div className="momentum-strip" aria-label="Attack momentum">
                            <span className="momentum-label">Momentum</span>
                            <div className="momentum-bars">
                                {momentumBuckets.map((b) => (
                                    <div className="momentum-col" key={b.index}>
                                        <div className="momentum-half top">
                                            {b.homePct > 0 && (
                                                <div
                                                    className="momentum-bar home"
                                                    style={{ height: `${Math.max(12, b.homePct)}%` }}
                                                />
                                            )}
                                        </div>
                                        <div className="momentum-half bottom">
                                            {b.awayPct > 0 && (
                                                <div
                                                    className="momentum-bar away"
                                                    style={{ height: `${Math.max(12, b.awayPct)}%` }}
                                                />
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <>
                    <div className="xg-svg-wrap">
                        <svg
                            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                            width="100%"
                            role="img"
                            aria-label={`Cumulative expected goals: ${homeLabel} versus ${awayLabel}, ${sourceLabel}`}
                            onMouseMove={handleMouseMove}
                            onMouseLeave={() => setHoverMinute(null)}
                        >
                            <defs>
                                <linearGradient id="xgGradHome" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={COLOR_A} stopOpacity="0.18" />
                                    <stop offset="100%" stopColor={COLOR_A} stopOpacity="0" />
                                </linearGradient>
                                <linearGradient id="xgGradAway" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={COLOR_B} stopOpacity="0.16" />
                                    <stop offset="100%" stopColor={COLOR_B} stopOpacity="0" />
                                </linearGradient>
                            </defs>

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
                                            y={PLOT_BOTTOM + 15}
                                            fontSize={10}
                                            fill={COLOR_AXIS_TEXT}
                                            textAnchor="middle"
                                        >
                                            {tick === 90 ? "90'" : String(tick)}
                                        </text>
                                    </g>
                                );
                            })}

                            {pointsA !== "" && (
                                <polygon points={areaPoints(pointsA)} fill="url(#xgGradHome)" />
                            )}
                            {pointsB !== "" && (
                                <polygon points={areaPoints(pointsB)} fill="url(#xgGradAway)" />
                            )}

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
                                                strokeDasharray="3 4"
                                            />
                                            <text
                                                x={x}
                                                y={labelY}
                                                fontSize={9}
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
                                    const labelY = Math.max(y - 10, PLOT_TOP + 10);
                                    return (
                                        <g key={`goal-${event.minute}-${index}`}>
                                            <circle
                                                cx={x}
                                                cy={y}
                                                r={4.5}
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
                                        r={2.8}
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
                                    strokeWidth={2.25}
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

                            {hoverMinute !== null && hoverA !== null && hoverB !== null && (
                                <g pointerEvents="none">
                                    <line
                                        x1={px(xOf(hoverMinute))}
                                        y1={PLOT_TOP}
                                        x2={px(xOf(hoverMinute))}
                                        y2={PLOT_BOTTOM}
                                        stroke="rgba(255, 255, 255, 0.28)"
                                        strokeWidth={1}
                                    />
                                    <circle
                                        cx={px(xOf(hoverMinute))}
                                        cy={px(yOf(hoverA))}
                                        r={4}
                                        fill={COLOR_A}
                                        stroke={COLOR_RING}
                                        strokeWidth={1.5}
                                    />
                                    <circle
                                        cx={px(xOf(hoverMinute))}
                                        cy={px(yOf(hoverB))}
                                        r={4}
                                        fill={COLOR_B}
                                        stroke={COLOR_RING}
                                        strokeWidth={1.5}
                                    />
                                </g>
                            )}
                        </svg>

                        {hoverMinute !== null && hoverA !== null && hoverB !== null && (
                            <div
                                className="xg-tooltip"
                                style={{ left: `${tooltipLeftPct}%` }}
                                role="status"
                            >
                                <div className="xg-tooltip-min">{hoverMinute}&apos;</div>
                                <div className="xg-tooltip-row">
                                    <span className="dot home" />
                                    <span>{homeLabel.slice(0, 3).toUpperCase()}</span>
                                    <strong>{formatScaledXg(hoverA)}</strong>
                                </div>
                                <div className="xg-tooltip-row">
                                    <span className="dot away" />
                                    <span>{awayLabel.slice(0, 3).toUpperCase()}</span>
                                    <strong>{formatScaledXg(hoverB)}</strong>
                                </div>
                                {nearbyEvent !== undefined && (
                                    <div className="xg-tooltip-event">{nearbyEvent.label}</div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="momentum-strip" aria-label="Attack momentum">
                        <span className="momentum-label">Momentum</span>
                        <div className="momentum-bars">
                            {momentumBuckets.map((b) => (
                                <div className="momentum-col" key={b.index}>
                                    <div className="momentum-half top">
                                        {b.homePct > 0 && (
                                            <div
                                                className="momentum-bar home"
                                                style={{ height: `${Math.max(12, b.homePct)}%` }}
                                            />
                                        )}
                                    </div>
                                    <div className="momentum-half bottom">
                                        {b.awayPct > 0 && (
                                            <div
                                                className="momentum-bar away"
                                                style={{ height: `${Math.max(12, b.awayPct)}%` }}
                                            />
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </>
            )}

            <p className="xg-caption">{sourceLabel}</p>
        </figure>
    );
}
