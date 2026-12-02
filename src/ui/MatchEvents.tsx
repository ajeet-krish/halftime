import type { XgEvent } from "../data/statsSource";

/**
 * GameCenter/FotMob-style events timeline for the Match Story.
 *
 * Presentational only: filters by the replayed clock minute, renders
 * PERIOD events as divider rows, and maps each event kind to a chip
 * class and human label.
 */

/** Event kinds across the current and extended statsSource unions. */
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

/** First 3 characters of a team name, uppercased (mirrors MatchRail). */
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

export function MatchEvents({
    events,
    homeLabel,
    awayLabel,
    clockMinute,
}: MatchEventsProps) {
    const homeAbbr = abbr(homeLabel);
    const awayAbbr = abbr(awayLabel);

    const visible = events
        .filter((e) => clockMinute === null || e.minute <= clockMinute)
        .slice()
        .sort((a, b) => a.minute - b.minute);

    if (visible.length === 0) {
        return null;
    }

    return (
        <section className="events-block" aria-label="Match events">
            <h4 className="events-title">Match events</h4>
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
                        <span className={"event-kind " + kindClass(e.kind)}>
                            {kindLabel(e.kind)}
                        </span>
                        <span className="event-label">{e.label}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}
