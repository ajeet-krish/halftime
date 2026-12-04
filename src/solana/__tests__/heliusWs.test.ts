import { describe, expect, test, vi } from "vitest";
import {
    createSolanaAccountWatcher,
    deriveSolanaWsUrl,
    type WebSocketLike,
} from "../heliusWs";

class MockWebSocket implements WebSocketLike {
    static instances: MockWebSocket[] = [];
    readyState = 1;
    onopen: ((ev: unknown) => void) | null = null;
    onmessage: ((ev: { data: string }) => void) | null = null;
    onerror: ((ev: unknown) => void) | null = null;
    onclose: ((ev: unknown) => void) | null = null;
    sent: string[] = [];
    closed = false;

    constructor(_url: string) {
        MockWebSocket.instances.push(this);
    }

    send(data: string) {
        this.sent.push(data);
    }

    close() {
        this.closed = true;
    }
}

describe("deriveSolanaWsUrl", () => {
    test("converts https RPC to wss and falls back cleanly for relative /api/rpc", () => {
        expect(deriveSolanaWsUrl("https://devnet.helius-rpc.com/?api-key=k")).toBe(
            "wss://devnet.helius-rpc.com/?api-key=k",
        );
        expect(deriveSolanaWsUrl("/api/rpc")).toBe("wss://api.devnet.solana.com");
        expect(
            deriveSolanaWsUrl("/api/rpc", "wss://custom.devnet.example"),
        ).toBe("wss://custom.devnet.example");
    });
});

describe("createSolanaAccountWatcher", () => {
    test("subscribes to accounts, fires onAccountChange, and cleans up on stop", () => {
        MockWebSocket.instances = [];
        const onChange = vi.fn();
        const watcher = createSolanaAccountWatcher({
            wsUrl: "wss://api.devnet.solana.com",
            pubkeys: ["PdaPubkey111", "WalletPubkey222"],
            onAccountChange: onChange,
            WebSocketImpl: MockWebSocket,
        });

        watcher.start();
        const ws = MockWebSocket.instances[0];
        expect(ws).toBeDefined();
        ws?.onopen?.({});

        expect(ws?.sent).toHaveLength(2);
        const sub1 = JSON.parse(ws?.sent[0] ?? "{}") as { id: number; method: string };
        expect(sub1.method).toBe("accountSubscribe");

        ws?.onmessage?.({
            data: JSON.stringify({ jsonrpc: "2.0", id: sub1.id, result: 42 }),
        });
        ws?.onmessage?.({
            data: JSON.stringify({
                jsonrpc: "2.0",
                method: "accountNotification",
                params: { subscription: 42 },
            }),
        });

        expect(onChange).toHaveBeenCalledWith("PdaPubkey111");

        watcher.stop();
        expect(ws?.closed).toBe(true);
    });
});
