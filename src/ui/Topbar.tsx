import { useEffect, useRef } from "react";
import { format_cents_signed } from "../domain/money";
import type { SourceMode } from "../data/source";
import { rpcSourceLabel } from "../solana/config";
import { useWalletAddress, usePasteAddress } from "../solana/wallet";
import { WalletChip } from "./WalletChip";
import { CloseIcon, RefreshIcon, SearchIcon } from "./Icons";

interface TopbarProps {
    mode: SourceMode;
    fixtureLabel: string;
    totalPnlCents: bigint;
    walletTokenCount?: number | null;
    fallbackReason?: string | null;
    lastSyncedTs?: number | null;
    viewMode: "demo" | "live-board";
    onViewModeChange: (mode: "demo" | "live-board") => void;
    liveCount: number;
    searchQuery: string;
    onSearchQueryChange: (q: string) => void;
    isSyncing: boolean;
    onSyncNow: () => void;
    onCopyAddress?: (address: string) => void;
}

function formatSyncTime(ts: number): string {
    const d = new Date(ts);
    const hh = d.getHours().toString().padStart(2, "0");
    const mm = d.getMinutes().toString().padStart(2, "0");
    const ss = d.getSeconds().toString().padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
}

export function Topbar(props: TopbarProps) {
    const { address, connecting, connect, disconnect } = useWalletAddress();
    const { pasted, setPasted } = usePasteAddress();
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isEditable =
                target !== null &&
                (target.tagName === "INPUT" ||
                    target.tagName === "TEXTAREA" ||
                    target.tagName === "SELECT" ||
                    target.isContentEditable);

            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                searchInputRef.current?.focus();
                searchInputRef.current?.select();
                return;
            }

            if (e.key === "/" && !isEditable) {
                e.preventDefault();
                searchInputRef.current?.focus();
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const pnlClass =
        props.totalPnlCents > 0n
            ? "slate-pnl-value pos"
            : props.totalPnlCents < 0n
              ? "slate-pnl-value neg"
              : "slate-pnl-value";
    const syncSuffix =
        props.lastSyncedTs !== null && props.lastSyncedTs !== undefined
            ? ` (synced ${formatSyncTime(props.lastSyncedTs)})`
            : "";

    return (
        <header className="topbar">
            <div className="topbar-left">
                <div className="brand">
                    <img src="/favicon.svg" alt="" className="brand-logo" aria-hidden="true" />
                    <span className="brand-text">Halftime</span>
                </div>

                <nav className="top-nav" aria-label="Primary view">
                    <button
                        type="button"
                        className={`top-nav-btn${props.viewMode === "demo" ? " is-active" : ""}`}
                        onClick={() => props.onViewModeChange("demo")}
                    >
                        Demo Slate
                    </button>
                    <button
                        type="button"
                        className={`top-nav-btn${props.viewMode === "live-board" ? " is-active" : ""}`}
                        onClick={() => props.onViewModeChange("live-board")}
                    >
                        Live Board
                        {props.liveCount > 0 && (
                            <span className="top-nav-live">{props.liveCount}</span>
                        )}
                    </button>
                </nav>
            </div>

            <div className="search-pill topbar-search">
                <SearchIcon className="search-icon" width={15} height={15} />
                <input
                    ref={searchInputRef}
                    type="search"
                    className="search-input"
                    value={props.searchQuery}
                    onChange={(e) => props.onSearchQueryChange(e.currentTarget.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            if (props.searchQuery !== "") {
                                e.stopPropagation();
                                props.onSearchQueryChange("");
                            } else {
                                searchInputRef.current?.blur();
                            }
                        }
                    }}
                    placeholder="Search matches, teams, leagues..."
                    aria-label="Search matches, teams, leagues, or markets"
                />
                {props.searchQuery !== "" ? (
                    <button
                        type="button"
                        className="search-clear"
                        aria-label="Clear search"
                        onClick={() => {
                            props.onSearchQueryChange("");
                            searchInputRef.current?.focus();
                        }}
                    >
                        <CloseIcon width={13} height={13} />
                    </button>
                ) : (
                    <kbd className="search-kbd" aria-hidden="true">
                        /
                    </kbd>
                )}
            </div>

            <div className="topbar-right">
                <button
                    type="button"
                    className="btn-glass"
                    disabled={props.isSyncing}
                    onClick={props.onSyncNow}
                    title={`${props.mode === "live" ? "Live mode" : "Fixture data"}${syncSuffix}`}
                >
                    <RefreshIcon
                        className={`sync-icon${props.isSyncing ? " is-spinning" : ""}`}
                        width={13}
                        height={13}
                    />
                    {props.isSyncing ? "Syncing" : "Sync"}
                </button>

                {(address !== null || pasted !== null) && (
                    <span
                        className="badge"
                        title={`Wallet scan via ${rpcSourceLabel()}`}
                    >
                        {rpcSourceLabel()}
                        {props.walletTokenCount !== null &&
                        props.walletTokenCount !== undefined
                            ? ` (${props.walletTokenCount})`
                            : ""}
                    </span>
                )}

                <WalletChip
                    address={address}
                    pasted={pasted}
                    connecting={connecting}
                    onConnect={connect}
                    onDisconnect={disconnect}
                    onPaste={setPasted}
                    onCopy={props.onCopyAddress}
                />

                <div className="slate-pnl">
                    <div className="slate-pnl-label">Slate PnL</div>
                    <div className={pnlClass} key={props.totalPnlCents.toString()}>
                        {format_cents_signed(props.totalPnlCents)}
                    </div>
                </div>
            </div>
        </header>
    );
}
