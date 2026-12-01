/**
 * Read only wallet layer for Halftime.
 *
 * Publishes one shared Kit client (wallet plugin plus cluster RPC) through
 * @solana/react's ClientProvider and exposes three narrow hooks so UI code
 * never touches Kit or wallet standard types directly. Nothing in this module
 * builds, signs, or sends transactions.
 */
import { createClient, createSolanaRpc, extendClient } from "@solana/kit";
import { walletWithoutSigner } from "@solana/kit-plugin-wallet";
import {
    useConnect,
    useConnectedWallet,
    useDisconnect,
    useWallets,
    useWalletStatus,
} from "@solana/kit-plugin-wallet/react";
import { ClientProvider, useClient } from "@solana/react";
import { useSyncExternalStore, type ReactElement, type ReactNode } from "react";

import { CLUSTER, RPC_URL } from "./config";

/**
 * Wallet discovery tracks the configured cluster, so the displayed wallet
 * always matches the devnet only demo rule.
 */
const WALLET_CHAIN = `solana:${CLUSTER}` as const;

/**
 * The single Kit client for the app: wallet namespace for address display,
 * plus the cluster RPC for read paths that follow this layer.
 */
const appClient = extendClient(createClient().use(walletWithoutSigner({ chain: WALLET_CHAIN })), {
    rpc: createSolanaRpc(RPC_URL),
});

export interface WalletAddress {
    /** Base58 address of the connected account, or null while disconnected. */
    address: string | null;
    /** True while a connect flow or a silent reconnect is in flight. */
    connecting: boolean;
    /** Runs the wallet standard connect flow on the first discovered wallet. */
    connect: () => void;
    /** Disconnects the active wallet. */
    disconnect: () => void;
}

export interface PasteAddress {
    /** Manually pasted address shown when no wallet extension is present, or null. */
    pasted: string | null;
    /** Stores or clears the pasted address. */
    setPasted: (value: string | null) => void;
}

/**
 * Publishes the shared Kit client to the app subtree. Wrap the app root once;
 * every wallet hook below reads through this provider.
 */
export function SolanaWalletProvider({ children }: { children?: ReactNode }): ReactElement {
    return <ClientProvider client={appClient}>{children}</ClientProvider>;
}

/**
 * Address display for the connected wallet standard account.
 *
 * connect() does nothing when no wallet extension is discovered, and the
 * paste fallback covers that case. No signing path exists in this hook.
 */
export function useWalletAddress(): WalletAddress {
    const client = useClient<typeof appClient>();
    const connected = useConnectedWallet(client);
    const status = useWalletStatus(client);
    const wallets = useWallets(client);
    const connectAction = useConnect(client);
    const disconnectAction = useDisconnect(client);

    const connect = (): void => {
        const wallet = wallets.at(0);
        if (wallet === undefined) {
            return;
        }
        connectAction.dispatch(wallet);
    };

    const disconnect = (): void => {
        disconnectAction.dispatch();
    };

    return {
        address: connected?.account.address ?? null,
        connecting: status === "connecting" || status === "reconnecting",
        connect,
        disconnect,
    };
}

let pastedAddress: string | null = null;
const pasteListeners = new Set<() => void>();

function subscribeToPaste(listener: () => void): () => void {
    pasteListeners.add(listener);
    return () => {
        pasteListeners.delete(listener);
    };
}

function getPastedAddress(): string | null {
    return pastedAddress;
}

function setPastedAddress(value: string | null): void {
    if (pastedAddress === value) {
        return;
    }
    pastedAddress = value;
    for (const listener of pasteListeners) {
        listener();
    }
}

/**
 * Manual address fallback for machines without a wallet extension.
 *
 * Plain display state held outside any provider, so it works before the
 * wallet client settles and with no extension installed. It is never a signer.
 */
export function usePasteAddress(): PasteAddress {
    const pasted = useSyncExternalStore(subscribeToPaste, getPastedAddress);
    return { pasted, setPasted: setPastedAddress };
}
