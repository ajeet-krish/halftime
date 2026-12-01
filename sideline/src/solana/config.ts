const env = import.meta.env as Record<string, string | undefined>;

/** Devnet RPC endpoint. Override with VITE_SOLANA_RPC_URL at build time. */
export const RPC_URL: string = env.VITE_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

/** SPL Memo program id (same on all clusters). */
export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/** Cluster label used in UI and explorer links. */
export const CLUSTER = "devnet" as const;

/**
 * Explorer transaction link for a signature on devnet.
 */
export function explorerTxUrl(signature: string): string {
    return `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;
}

/**
 * Explorer address link for a pubkey on devnet.
 */
export function explorerAddressUrl(address: string): string {
    return `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
}
