import { useState, type CSSProperties, type MouseEvent } from "react";

interface WalletChipProps {
    address: string | null;
    pasted: string | null;
    connecting: boolean;
    onConnect: () => void;
    onDisconnect: () => void;
    onPaste: (address: string | null) => void;
}

function truncateAddress(s: string): string {
    if (s.length <= 9) {
        return s;
    }
    return `${s.slice(0, 4)}...${s.slice(-4)}`;
}

const inputStyle: CSSProperties = {
    background: "var(--pitch)",
    border: "1px solid var(--line)",
    color: "var(--chalk)",
    padding: "4px 8px",
    borderRadius: "6px",
    fontFamily: "var(--font-data)",
    fontSize: "12px",
    width: "180px",
};

export function WalletChip(props: WalletChipProps) {
    const [draft, setDraft] = useState("");

    const submitPaste = () => {
        const trimmed = draft.trim();
        setDraft("");
        props.onPaste(trimmed || null);
    };

    const trackPointer = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    return (
        <span
            style={{
                display: "inline-flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
            }}
        >
            {props.address !== null ? (
                <>
                    <span
                        className="authority-chip"
                        title={props.address}
                    >
                        {truncateAddress(props.address)}
                    </span>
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
                    <span
                        className="authority-chip"
                        title={props.pasted}
                    >
                        {truncateAddress(props.pasted)}
                    </span>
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
                    {props.connecting ? "Connecting..." : "Connect wallet"}
                </button>
            )}

            {props.address === null && props.pasted === null && (
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <input
                        type="text"
                        placeholder="Paste wallet address"
                        aria-label="Paste wallet address"
                        value={draft}
                        onInput={(e) => setDraft(e.currentTarget.value)}
                        style={inputStyle}
                    />
                    <button
                        type="button"
                        className="badge badge-devnet cta-glow"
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
