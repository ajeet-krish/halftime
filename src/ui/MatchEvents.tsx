import { useState } from "react";
import type { XgEvent } from "../data/statsSource";

type EventKind =
    | XgEvent["kind"]
    | "SHOT"
    | "SAVE"
    | "YELLOW"
    | "RED"
    | "PENALTY"
    | "SUB"
    | "INJURY";

export interface MatchEventsProps {
    events: XgEvent[];
    homeLabel: string;
    awayLabel: string;
    /** Current match minute (from the replayed clock); null = show all events. */
    clockMinute: number | null;
}

function abbr(name: string): string {
    return name.slice(0, 3).toUpperCase();
}

function kindClass(kind: EventKind): string {
    switch (kind) {
        case "GOAL":
            return "goal";
        case "SHOT":
            return "shot";
        case "SAVE":
            return "save";
        case "YELLOW":
            return "yellow";
        case "RED":
            return "red";
        case "PENALTY":
            return "penalty";
        case "SUB":
            return "sub";
        case "INJURY":
            return "injury";
        case "CHANCE":
            return "chance";
        case "PERIOD":
            return "period";
        default:
            return "shot";
    }
}

function kindLabel(kind: EventKind): string {
    switch (kind) {
        case "GOAL":
            return "Goal";
        case "SHOT":
            return "Shot";
        case "SAVE":
            return "Save";
        case "YELLOW":
            return "Yellow";
        case "RED":
            return "Red";
        case "PENALTY":
            return "Penalty";
        case "SUB":
            return "Sub";
        case "INJURY":
            return "Injury";
        case "CHANCE":
            return "Chance";
        case "PERIOD":
            return "Period";
        default:
            return "Event";
    }
}

function EventGlyph({ kind }: { kind: EventKind }) {
    const common = {
        width: 12,
        height: 12,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.8,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
        "aria-hidden": true,
    };

    if (kind === "GOAL" || kind === "PENALTY") {
        return (
            <svg {...common}>
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
        );
    }
    if (kind === "YELLOW" || kind === "RED") {
        return (
            <svg {...common}>
                <rect x="6" y="3" width="12" height="18" rx="2" fill="currentColor" />
            </svg>
        );
    }
    if (kind === "SUB") {
        return (
            <svg {...common}>
                <path d="m7 16 4-4-4-4" />
                <path d="m17 8-4 4 4 4" />
            </svg>
        );
    }
    if (kind === "SAVE") {
        return (
            <svg {...common}>
                <path d="M12 3 4 7v5c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V7l-8-4Z" />
            </svg>
        );
    }
    if (kind === "PERIOD") {
        return (
            <svg {...common}>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
            </svg>
        );
    }
    return (
        <svg {...common}>
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2" />
        </svg>
    );
}

const KEY_KINDS = new Set<EventKind>([
    "GOAL",
    "PENALTY",
    "RED",
    "YELLOW",
    "CHANCE",
    "PERIOD",
]);

export function MatchEvents({
    events,
    homeLabel,
    awayLabel,
    clockMinute,
}: MatchEventsProps) {
    const [filter, setFilter] = useState<"all" | "key">("all");
    const homeAbbr = abbr(homeLabel);
    const awayAbbr = abbr(awayLabel);

    const visible = events
        .filter((e) => clockMinute === null || e.minute <= clockMinute)
        .filter((e) => filter === "all" || KEY_KINDS.has(e.kind))
        .slice()
        .sort((a, b) => a.minute - b.minute);

    if (visible.length === 0 && filter === "all") {
        return null;
    }

    return (
        <section
            className="events-block"
            aria-label="Match events"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="events-head">
                <h4 className="events-title">Match events</h4>
                <div className="events-filter" role="group" aria-label="Event filter">
                    <button
                        type="button"
                        className={`events-filter-btn${filter === "all" ? " is-active" : ""}`}
                        onClick={() => setFilter("all")}
                    >
                        All
                    </button>
                    <button
                        type="button"
                        className={`events-filter-btn${filter === "key" ? " is-active" : ""}`}
                        onClick={() => setFilter("key")}
                    >
                        Key
                    </button>
                </div>
            </div>
            <ol className="events-list">
                {visible.map((e, i) => (
                    <li
                        key={`${e.minute}-${e.kind}-${i}`}
                        className={
                            "event-row" + (e.kind === "PERIOD" ? " event-period" : "")
                        }
                    >
                        <span className="event-minute">{e.minuteLabel}</span>
                        <span
                            className={"event-team " + (e.team === "A" ? "home" : "away")}
                        >
                            {e.team === "A" ? homeAbbr : awayAbbr}
                        </span>
                        <span className={"event-glyph " + kindClass(e.kind)}>
                            <EventGlyph kind={e.kind} />
                        </span>
                        <span className={"event-kind " + kindClass(e.kind)}>
                            {kindLabel(e.kind)}
                        </span>
                        <span className="event-label" title={e.label}>
                            {e.label}
                        </span>
                    </li>
                ))}
            </ol>
        </section>
    );
}
