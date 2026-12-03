import { RPC_URL } from "./config";

const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export interface WalletTokenBalance {
    mint: string;
    amountRaw: string;
    decimals: number;
    uiAmountString: string;
}

interface ParsedTokenAccountEntry {
    account?: {
        data?: {
            parsed?: {
                info?: {
                    mint?: string;
                    tokenAmount?: {
                        amount?: string;
                        decimals?: number;
                        uiAmountString?: string;
                    };
                };
            };
        };
    };
}

/**
 * Read-only scan of SPL token accounts held by a Solana pubkey via the
 * configured RPC (Helius devnet proxy when enabled, else public devnet).
 * Used to surface on-chain outcome tokens (e.g. pm-AMM YES/NO shares)
 * without ever signing or submitting transactions.
 */
export async function fetchWalletTokenAccounts(
    ownerPubkey: string,
    rpcUrl: string = RPC_URL,
): Promise<WalletTokenBalance[]> {
    const response = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "getTokenAccountsByOwner",
            params: [
                ownerPubkey,
                { programId: SPL_TOKEN_PROGRAM_ID },
                { encoding: "jsonParsed" },
            ],
        }),
    });
    if (!response.ok) {
        throw new Error(`RPC HTTP ${response.status} ${response.statusText}`.trim());
    }
    const payload = (await response.json()) as {
        error?: { message?: string };
        result?: { value?: ParsedTokenAccountEntry[] };
    };
    if (payload.error) {
        throw new Error(payload.error.message ?? "RPC error");
    }
    const entries = payload.result?.value ?? [];
    const balances: WalletTokenBalance[] = [];
    for (const entry of entries) {
        const info = entry.account?.data?.parsed?.info;
        const mint = info?.mint;
        const tokenAmount = info?.tokenAmount;
        if (!mint || !tokenAmount?.amount) continue;
        if (BigInt(tokenAmount.amount) === 0n) continue;
        balances.push({
            mint,
            amountRaw: tokenAmount.amount,
            decimals: tokenAmount.decimals ?? 0,
            uiAmountString: tokenAmount.uiAmountString ?? tokenAmount.amount,
        });
    }
    return balances;
}
