/**
 * Read-only Solana / Helius WebSocket account watcher for instant on-chain
 * updates (ChainHead PDA provenance + active wallet account changes).
 *
 * Never embeds server-side Helius API keys in the client: when RPC_URL is a
 * relative proxy ("/api/rpc"), falls back to public devnet WSS unless
 * VITE_SOLANA_WS_URL is explicitly configured.
 */

export type WsConnectionStatus = "idle" | "connecting" | "connected" | "offline";

const FALLBACK_DEVNET_WS = "wss://api.devnet.solana.com";
const MIN_RECONNECT_MS = 2_000;
const MAX_RECONNECT_MS = 30_000;

/** Derives a WebSocket URL from RPC_URL or an explicit VITE_SOLANA_WS_URL override. */
export function deriveSolanaWsUrl(
    rpcUrl: string,
    explicitWsUrl?: string,
): string {
    const explicit = explicitWsUrl?.trim();
    if (explicit) {
        return explicit;
    }
    const trimmed = rpcUrl.trim();
    if (trimmed.startsWith("https://")) {
        return `wss://${trimmed.slice("https://".length)}`;
    }
    if (trimmed.startsWith("http://")) {
        return `ws://${trimmed.slice("http://".length)}`;
    }
    return FALLBACK_DEVNET_WS;
}

export interface WebSocketLike {
    readyState: number;
    onopen: ((ev: unknown) => void) | null;
    onmessage: ((ev: { data: string }) => void) | null;
    onerror: ((ev: unknown) => void) | null;
    onclose: ((ev: unknown) => void) | null;
    send: (data: string) => void;
    close: () => void;
}

export interface AccountWatcherOptions {
    wsUrl: string;
    pubkeys: string[];
    onAccountChange: (pubkey: string) => void;
    onStatusChange?: (status: WsConnectionStatus) => void;
    WebSocketImpl?: new (url: string) => WebSocketLike;
}

export interface AccountWatcher {
    start: () => void;
    stop: () => void;
}

/**
 * Subscribes to Solana account notifications via JSON-RPC `accountSubscribe`
 * and reconnects with exponential backoff on unexpected socket close.
 */
export function createSolanaAccountWatcher(
    options: AccountWatcherOptions,
): AccountWatcher {
    const uniquePubkeys = Array.from(
        new Set(options.pubkeys.map((p) => p.trim()).filter(Boolean)),
    );
    const WsCtor =
        options.WebSocketImpl ??
        (typeof WebSocket !== "undefined"
            ? (WebSocket as unknown as new (url: string) => WebSocketLike)
            : null);

    let stopped = false;
    let socket: WebSocketLike | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    const subIdToPubkey = new Map<number, string>();
    const reqIdToPubkey = new Map<number, string>();
    let nextReqId = 1;

    const setStatus = (status: WsConnectionStatus) => {
        options.onStatusChange?.(status);
    };

    const clearReconnect = () => {
        if (reconnectTimer !== null) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
    };

    const connect = () => {
        if (stopped || WsCtor === null || uniquePubkeys.length === 0) {
            setStatus("idle");
            return;
        }
        clearReconnect();
        subIdToPubkey.clear();
        reqIdToPubkey.clear();
        setStatus("connecting");

        let ws: WebSocketLike;
        try {
            ws = new WsCtor(options.wsUrl);
        } catch {
            setStatus("offline");
            scheduleReconnect();
            return;
        }
        socket = ws;

        ws.onopen = () => {
            if (stopped) {
                ws.close();
                return;
            }
            reconnectAttempts = 0;
            setStatus("connected");
            for (const pubkey of uniquePubkeys) {
                const id = nextReqId++;
                reqIdToPubkey.set(id, pubkey);
                ws.send(
                    JSON.stringify({
                        jsonrpc: "2.0",
                        id,
                        method: "accountSubscribe",
                        params: [
                            pubkey,
                            { commitment: "confirmed", encoding: "base64" },
                        ],
                    }),
                );
            }
        };

        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(ev.data) as {
                    id?: number;
                    result?: number;
                    method?: string;
                    params?: { subscription?: number };
                };
                if (typeof msg.id === "number" && typeof msg.result === "number") {
                    const pubkey = reqIdToPubkey.get(msg.id);
                    if (pubkey) {
                        subIdToPubkey.set(msg.result, pubkey);
                    }
                    return;
                }
                if (
                    msg.method === "accountNotification" &&
                    typeof msg.params?.subscription === "number"
                ) {
                    const pubkey = subIdToPubkey.get(msg.params.subscription);
                    if (pubkey) {
                        options.onAccountChange(pubkey);
                    }
                }
            } catch {
                // Ignore malformed frames
            }
        };

        ws.onerror = () => {
            setStatus("offline");
        };

        ws.onclose = () => {
            if (socket === ws) {
                socket = null;
            }
            if (!stopped) {
                setStatus("offline");
                scheduleReconnect();
            }
        };
    };

    const scheduleReconnect = () => {
        if (stopped) return;
        clearReconnect();
        const delay = Math.min(
            MAX_RECONNECT_MS,
            MIN_RECONNECT_MS * 2 ** reconnectAttempts,
        );
        reconnectAttempts += 1;
        reconnectTimer = setTimeout(() => {
            connect();
        }, delay);
    };

    return {
        start() {
            stopped = false;
            connect();
        },
        stop() {
            stopped = true;
            clearReconnect();
            if (socket !== null) {
                socket.onclose = null;
                socket.onerror = null;
                socket.onmessage = null;
                socket.onopen = null;
                socket.close();
                socket = null;
            }
            setStatus("idle");
        },
    };
}
