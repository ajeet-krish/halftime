import { useState, type MouseEvent } from "react";
import { CopyIcon, WalletIcon } from "./Icons";

interface WalletChipProps {
    address: string | null;
    pasted: string | null;
    connecting: boolean;
    onConnect: () => void;
    onDisconnect: () => void;
    onPaste: (address: string | null) => void;
    onCopy?: (address: string) => void;
}

function truncateAddress(s: string): string {
    if (s.length <= 9) {
        return s;
    }
    return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

export function WalletChip(props: WalletChipProps) {
    const [draft, setDraft] = useState("");

    const submitPaste = () => {
        const trimmed = draft.trim();
        setDraft("");
        props.onPaste(trimmed || null);
    };

    const copyAddress = async (addr: string) => {
        try {
            await navigator.clipboard?.writeText(addr);
        } catch {
            // Clipboard may be unavailable in restricted contexts
        }
        props.onCopy?.(addr);
    };

    const trackPointer = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    return (
        <span className="wallet-chip">
            {props.address !== null ? (
                <>
                    <button
                        type="button"
                        className="wallet-address-btn"
                        title={`Copy ${props.address}`}
                        onClick={() => void copyAddress(props.address!)}
                    >
                        <WalletIcon width={13} height={13} />
                        {truncateAddress(props.address)}
                        <CopyIcon width={12} height={12} />
                    </button>
                    <button
                        type="button"
                        className="badge badge-devnet"
                        onClick={props.onDisconnect}
                    >
                        Disconnect
                    </button>
                </>
            ) : props.pasted !== null ? (
                <>
                    <button
                        type="button"
                        className="wallet-address-btn"
                        title={`Copy ${props.pasted}`}
                        onClick={() => void copyAddress(props.pasted!)}
                    >
                        <WalletIcon width={13} height={13} />
                        {truncateAddress(props.pasted)}
                        <CopyIcon width={12} height={12} />
                    </button>
                    <button
                        type="button"
                        className="badge badge-devnet"
                        onClick={() => props.onPaste(null)}
                    >
                        Clear
                    </button>
                </>
            ) : (
                <button
                    type="button"
                    className="badge badge-devnet cta-glow"
                    onClick={props.onConnect}
                    onPointerMove={trackPointer}
                    disabled={props.connecting}
                >
                    <WalletIcon width={13} height={13} />
                    {props.connecting ? "Connecting..." : "Connect wallet"}
                </button>
            )}

            {props.address === null && props.pasted === null && (
                <span className="wallet-paste-group">
                    <input
                        type="text"
                        className="glass-input"
                        placeholder="Paste wallet address"
                        aria-label="Paste wallet address"
                        value={draft}
                        onInput={(e) => setDraft(e.currentTarget.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                submitPaste();
                            }
                        }}
                    />
                    <button
                        type="button"
                        className="badge badge-devnet"
                        onClick={submitPaste}
                        onPointerMove={trackPointer}
                        aria-label="Use pasted wallet address"
                    >
                        Use
                    </button>
                </span>
            )}
        </span>
    );
}
