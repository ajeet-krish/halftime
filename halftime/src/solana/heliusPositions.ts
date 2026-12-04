import type { Position, Side } from "../data/source";
import { RPC_URL } from "./config";

const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export interface WalletTokenBalance {
    mint: string;
    amountRaw: string;
    decimals: number;
    uiAmountString: string;
}

export interface KnownOutcomeMint {
    mint: string;
    label: string;
    side: Side;
    matchId: string | null;
    venue: string;
}

/**
 * Registry for known devnet prediction-market / pm-AMM outcome token mints.
 * Unrecognized SPL mints still surface as generic read-only holdings.
 */
export const KNOWN_OUTCOME_MINTS: ReadonlyMap<string, KnownOutcomeMint> = new Map();

/**
 * Converts a raw SPL token amount + decimals into integer cents (BigInt only,
 * 1 unit = $1.00 = 100 cents). Zero floats.
 */
export function tokenAmountToCents(amountRaw: string, decimals: number): bigint {
    if (!/^\d+$/.test(amountRaw.trim())) {
        return 0n;
    }
    const raw = BigInt(amountRaw.trim());
    if (decimals >= 2) {
        return raw / 10n ** BigInt(decimals - 2);
    }
    return raw * 10n ** BigInt(2 - decimals);
}

/**
 * Maps scanned Helius SPL token balances into Halftime Position rows so
 * on-chain holdings render directly in the cockpit and open in PositionDrawer.
 */
export function mapTokenBalancesToPositions(
    balances: WalletTokenBalance[],
): Position[] {
    return balances.map((balance) => {
        const known = KNOWN_OUTCOME_MINTS.get(balance.mint);
        const shortMint =
            balance.mint.length > 8
                ? `${balance.mint.slice(0, 4)}...${balance.mint.slice(-4)}`
                : balance.mint;
        return {
            marketId: `spl-${balance.mint.slice(0, 8)}`,
            matchId: known?.matchId ?? null,
            eventPubkey: balance.mint,
            side: known?.side ?? "YES",
            sizeCents: tokenAmountToCents(balance.amountRaw, balance.decimals),
            entryPriceScaled: "5000",
            markPriceScaled: "5000",
            venue: known?.venue ?? "solana-spl",
            resolutionAuthority: "Solana SPL Token Program",
            criteriaText: `On-chain SPL token mint ${balance.mint} (${balance.uiAmountString} tokens)`,
            disputeSignal: null,
            marketQuestion: known?.label ?? `SPL Token ${shortMint}`,
            marketType: "PROP",
        };
    });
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
