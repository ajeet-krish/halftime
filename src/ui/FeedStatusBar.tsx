import type { MouseEvent } from "react";
import type { WsConnectionStatus } from "../solana/heliusWs";
import { RefreshIcon } from "./Icons";

export type FeedStatusLevel = "live" | "fallback" | "idle";

export interface FeedHealth {
    status: FeedStatusLevel;
    detail: string;
}

export interface FeedStatusBarProps {
    viewMode: "demo" | "live-board";
    onViewModeChange: (mode: "demo" | "live-board") => void;
    feeds: {
        heliusRpc: FeedHealth;
        heliusWs: WsConnectionStatus;
        espn: FeedHealth;
        polymarket: FeedHealth;
        jupiter: FeedHealth;
    };
    lastSyncedTs: number | null;
    isSyncing: boolean;
    onSyncNow: () => void;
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

export function FeedStatusBar({
    viewMode,
    onViewModeChange,
    feeds,
    lastSyncedTs,
    isSyncing,
    onSyncNow,
}: FeedStatusBarProps) {
    const trackPointer = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    const pills: Array<{ label: string; status: FeedStatusLevel; detail: string }> = [
        { label: "Helius RPC", ...feeds.heliusRpc },
        {
            label: "Helius WS",
            status: wsToStatus(feeds.heliusWs),
            detail: `Solana WebSocket: ${feeds.heliusWs}`,
        },
        { label: "ESPN", ...feeds.espn },
        { label: "Polymarket", ...feeds.polymarket },
        { label: "Jupiter", ...feeds.jupiter },
    ];

    return (
        <section className="feed-status-bar" aria-label="Live feeds and view mode">
            <div
                className="mode-toggle"
                role="group"
                aria-label="Slate view mode"
                data-active={viewMode}
            >
                <span className="mode-indicator" aria-hidden="true" />
                <button
                    type="button"
                    className={`mode-btn${viewMode === "demo" ? " is-active" : ""}`}
                    onClick={() => onViewModeChange("demo")}
                >
                    Demo slate
                </button>
                <button
                    type="button"
                    className={`mode-btn${viewMode === "live-board" ? " is-active" : ""}`}
                    onClick={() => onViewModeChange("live-board")}
                >
                    Live soccer board
                </button>
            </div>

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

            <div className="feed-actions">
                {lastSyncedTs !== null && (
                    <span className="pos-sub">Synced {formatTime(lastSyncedTs)}</span>
                )}
                <button
                    type="button"
                    className="badge badge-devnet cta-glow"
                    disabled={isSyncing}
                    onClick={onSyncNow}
                    onPointerMove={trackPointer}
                >
                    <RefreshIcon
                        className={`sync-icon${isSyncing ? " is-spinning" : ""}`}
                        width={13}
                        height={13}
                    />
                    {isSyncing ? "Syncing..." : "Sync now"}
                </button>
            </div>
        </section>
    );
}
