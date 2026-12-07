import { format_cents_signed } from "../domain/money";
import type { SourceMode } from "../data/source";
import { rpcSourceLabel } from "../solana/config";
import { useWalletAddress, usePasteAddress } from "../solana/wallet";
import { WalletChip } from "./WalletChip";

interface TopbarProps {
    mode: SourceMode;
    fixtureLabel: string;
    totalPnlCents: bigint;
    walletTokenCount?: number | null;
    fallbackReason?: string | null;
    lastSyncedTs?: number | null;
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
            <div className="brand">
                <img src="/favicon.svg" alt="" className="brand-logo" aria-hidden="true" />
                <span className="brand-text">Halftime</span>
            </div>
            <div className="badges">
                {props.mode === "live" ? (
                    <span
                        className="badge badge-devnet"
                        title={`${props.fixtureLabel}${syncSuffix}`}
                    >
                        Live mode
                    </span>
                ) : (
                    <span
                        className="badge badge-fixture"
                        title={`${props.fallbackReason ?? props.fixtureLabel}${syncSuffix}`}
                    >
                        Fixture data
                    </span>
                )}
                {(address !== null || pasted !== null) && (
                    <span
                        className="badge"
                        title={`Wallet scan via ${rpcSourceLabel()}`}
                    >
                        {rpcSourceLabel()}
                        {props.walletTokenCount !== null &&
                        props.walletTokenCount !== undefined
                            ? ` (${props.walletTokenCount} SPL)`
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
            </div>
            <div className="slate-pnl">
                <div className="slate-pnl-label">This slate</div>
                <div className={pnlClass} key={props.totalPnlCents.toString()}>
                    {format_cents_signed(props.totalPnlCents)}
                </div>
            </div>
        </header>
    );
}
