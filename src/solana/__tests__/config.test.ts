import { describe, expect, test, vi } from "vitest";
import { resolveRpcUrl, rpcSourceLabel } from "../config";
import {
    fetchWalletTokenAccounts,
    mapTokenBalancesToPositions,
    tokenAmountToCents,
} from "../heliusPositions";

describe("resolveRpcUrl & rpcSourceLabel", () => {
    test("defaults to public devnet when unset or blank", () => {
        expect(resolveRpcUrl(undefined)).toBe("https://api.devnet.solana.com");
        expect(resolveRpcUrl("   ")).toBe("https://api.devnet.solana.com");
    });

    test("preserves explicit Helius URL", () => {
        const url = "https://devnet.helius-rpc.com/?api-key=test-key";
        expect(resolveRpcUrl(url)).toBe(url);
        expect(rpcSourceLabel(url)).toBe("Helius devnet RPC");
    });

    test("labels relative /api/rpc proxy as Helius devnet RPC", () => {
        expect(rpcSourceLabel("/api/rpc")).toBe("Helius devnet RPC");
        expect(rpcSourceLabel("https://api.devnet.solana.com")).toBe(
            "Solana public devnet RPC",
        );
    });
});

describe("fetchWalletTokenAccounts", () => {
    test("filters out zero-balance token accounts and maps non-zero balances", async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                jsonrpc: "2.0",
                id: 1,
                result: {
                    value: [
                        {
                            account: {
                                data: {
                                    parsed: {
                                        info: {
                                            mint: "MintZero",
                                            tokenAmount: {
                                                amount: "0",
                                                decimals: 6,
                                                uiAmountString: "0",
                                            },
                                        },
                                    },
                                },
                            },
                        },
                        {
                            account: {
                                data: {
                                    parsed: {
                                        info: {
                                            mint: "MintYesShare",
                                            tokenAmount: {
                                                amount: "2500000",
                                                decimals: 6,
                                                uiAmountString: "2.5",
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    ],
                },
            }),
        });
        vi.stubGlobal("fetch", fetchMock);
        try {
            const balances = await fetchWalletTokenAccounts(
                "OwnerPubkey1111111111111111111111111111111",
                "https://devnet.helius-rpc.com/?api-key=test",
            );
            expect(balances).toEqual([
                {
                    mint: "MintYesShare",
                    amountRaw: "2500000",
                    decimals: 6,
                    uiAmountString: "2.5",
                },
            ]);
            expect(tokenAmountToCents("2500000", 6)).toBe(250n);
            const positions = mapTokenBalancesToPositions(balances);
            expect(positions).toHaveLength(1);
            expect(positions[0]?.sizeCents).toBe(250n);
            expect(positions[0]?.venue).toBe("solana-spl");
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
