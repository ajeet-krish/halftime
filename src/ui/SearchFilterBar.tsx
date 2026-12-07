import type { SourceMode } from "../data/source";
import type { WsConnectionStatus } from "../solana/heliusWs";
import type { FeedHealth, FeedStatusLevel } from "./FeedStatusBar";

interface SearchFilterBarProps {
    query: string;
    activeLeague: string;
    onLeagueChange: (league: string) => void;
    leagues: string[];
    liveOnly: boolean;
    onLiveOnlyChange: (v: boolean) => void;
    resultCount: number;
    totalCount: number;
    mode: SourceMode;
    fixtureLabel: string;
    fallbackReason?: string | null;
    lastSyncedTs: number | null;
    feeds: {
        heliusRpc: FeedHealth;
        heliusWs: WsConnectionStatus;
        espn: FeedHealth;
        polymarket: FeedHealth;
        jupiter: FeedHealth;
    };
}

function formatTime(ts: number): string {
    const d = new Date(ts);
    const hh = d.getHours().toString().padStart(2, "0");
    const mm = d.getMinutes().toString().padStart(2, "0");
    const ss = d.getSeconds().toString().padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
}

function wsToStatus(ws: WsConnectionStatus): FeedStatusLevel {
    if (ws === "connected") return "live";
    if (ws === "offline") return "fallback";
    return "idle";
}

export function SearchFilterBar({
    query,
    activeLeague,
    onLeagueChange,
    leagues,
    liveOnly,
    onLiveOnlyChange,
    resultCount,
    totalCount,
    mode,
    fixtureLabel,
    fallbackReason,
    lastSyncedTs,
    feeds,
}: SearchFilterBarProps) {
    const isFiltered =
        query.trim() !== "" || activeLeague !== "ALL" || liveOnly;

    const pills: Array<{ label: string; status: FeedStatusLevel; detail: string }> = [
        { label: "RPC", ...feeds.heliusRpc },
        {
            label: "WS",
            status: wsToStatus(feeds.heliusWs),
            detail: `Solana WebSocket: ${feeds.heliusWs}`,
        },
        { label: "ESPN", ...feeds.espn },
        { label: "Poly", ...feeds.polymarket },
        { label: "Jup", ...feeds.jupiter },
    ];

    return (
        <section
            className="subnav-bar"
            aria-label="League filters and live feed status"
        >
            <div className="filter-pills" role="group" aria-label="League and status filters">
                <button
                    type="button"
                    className={`subnav-tab${activeLeague === "ALL" && !liveOnly ? " is-active" : ""}`}
                    onClick={() => {
                        onLeagueChange("ALL");
                        onLiveOnlyChange(false);
                    }}
                >
                    Trending
                </button>
                <button
                    type="button"
                    className={`subnav-tab subnav-tab-live${liveOnly ? " is-active" : ""}`}
                    onClick={() => onLiveOnlyChange(!liveOnly)}
                    aria-pressed={liveOnly}
                >
                    <span className="filter-live-dot" aria-hidden="true" />
                    Live
                </button>
                {leagues.map((league) => (
                    <button
                        type="button"
                        key={league}
                        className={`subnav-tab${activeLeague === league ? " is-active" : ""}`}
                        onClick={() =>
                            onLeagueChange(activeLeague === league ? "ALL" : league)
                        }
                        aria-pressed={activeLeague === league}
                    >
                        {league}
                    </button>
                ))}
                {isFiltered && (
                    <span className="filter-count" aria-live="polite">
                        {resultCount} / {totalCount}
                    </span>
                )}
            </div>

            <div className="subnav-telemetry">
                <span
                    className={`badge ${mode === "live" ? "badge-devnet" : "badge-fixture"}`}
                    title={fallbackReason ?? fixtureLabel}
                >
                    {mode === "live" ? "Live mode" : "Fixture data"}
                </span>
                <div className="feed-pills">
                    {pills.map((pill) => (
                        <span
                            key={pill.label}
                            className={`feed-pill is-${pill.status}`}
                            title={pill.detail}
                        >
                            <span className="feed-dot" aria-hidden="true" />
                            {pill.label}
                        </span>
                    ))}
                </div>
                {lastSyncedTs !== null && (
                    <span className="pos-sub">{formatTime(lastSyncedTs)}</span>
                )}
            </div>
        </section>
    );
}
