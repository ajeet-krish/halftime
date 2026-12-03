const env = import.meta.env as Record<string, string | undefined>;

const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";

/**
 * Resolves the configured Solana devnet RPC endpoint.
 * Supports absolute URLs (e.g. Helius devnet RPC) or relative proxy paths
 * like "/api/rpc" (resolved against window.location.origin in the browser).
 */
export function resolveRpcUrl(rawUrl: string | undefined): string {
    const trimmed = rawUrl?.trim();
    if (!trimmed) {
        return DEFAULT_DEVNET_RPC;
    }
    if (trimmed.startsWith("/")) {
        if (typeof window !== "undefined" && window.location?.origin) {
            return new URL(trimmed, window.location.origin).toString();
        }
        return trimmed;
    }
    return trimmed;
}

/** Devnet RPC endpoint. Override with VITE_SOLANA_RPC_URL at build time. */
export const RPC_URL: string = resolveRpcUrl(env.VITE_SOLANA_RPC_URL);

/** Human-readable RPC source label without exposing any API key. */
export function rpcSourceLabel(url: string = RPC_URL): string {
    if (url.includes("helius-rpc.com") || url.endsWith("/api/rpc")) {
        return "Helius devnet RPC";
    }
    return "Solana public devnet RPC";
}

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
