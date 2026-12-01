// driver-keypair.json must be gitignored; never commit private key material.
//
// One-shot devnet provenance driver: signs a single SPL Memo record with the
// dedicated driver keypair (never the user wallet) and writes
// fixtures/provenance-proof.json for the UI to load.
//
// Run with: npx vite-node scripts/record-provenance.ts
// The config module reads import.meta.env, so a Vite-aware runner is required.
// A runner can also import writeRecord() and call it directly.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
    address,
    appendTransactionMessageInstructions,
    createKeyPairSignerFromBytes,
    createSignerFromKeyPair,
    createSolanaRpc,
    createTransactionMessage,
    generateKeyPair,
    getBase64EncodedWireTransaction,
    partiallySignTransactionMessageWithSigners,
    pipe,
    setTransactionMessageFeePayerSigner,
    setTransactionMessageLifetimeUsingBlockhash,
    writeKeyPair,
    type KeyPairSigner,
} from "@solana/kit";

import type { ProvenanceRecord } from "../src/data/source";
import { CLUSTER, explorerTxUrl, MEMO_PROGRAM_ID, RPC_URL } from "../src/solana/config";
import { encodeMemo, GENESIS_HASH } from "../src/solana/provenance";

const DRIVER_KEYPAIR_URL = new URL("./driver-keypair.json", import.meta.url);
const PROOF_URL = new URL("../fixtures/provenance-proof.json", import.meta.url);
const CONFIRM_TIMEOUT_MS = 30_000;
const CONFIRM_POLL_MS = 400;

interface ProvenanceProof {
    signature: string;
    memo: string;
    record: ProvenanceRecord;
    cluster: typeof CLUSTER;
    writtenAt: number;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function isMissingFileError(error: unknown): boolean {
    return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function describeChainError(value: unknown): string {
    if (typeof value === "string") {
        return value;
    }
    const rendered = JSON.stringify(value, (_key: string, entry: unknown) => {
        return typeof entry === "bigint" ? entry.toString() : entry;
    });
    return rendered ?? String(value);
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

function parseKeyPairBytes(raw: string): Uint8Array {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
        throw new Error("driver-keypair.json must contain a JSON array of 64 bytes");
    }
    const values: unknown[] = parsed;
    if (values.length !== 64) {
        throw new Error("driver-keypair.json must contain exactly 64 bytes");
    }
    const bytes = new Uint8Array(64);
    for (let i = 0; i < values.length; i++) {
        const value = values[i];
        if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 255) {
            throw new Error("driver-keypair.json must contain only integers from 0 to 255");
        }
        bytes[i] = value;
    }
    return bytes;
}

async function loadOrCreateDriver(): Promise<KeyPairSigner> {
    let raw: string | null = null;
    try {
        raw = await readFile(DRIVER_KEYPAIR_URL, "utf8");
    } catch (error) {
        if (!isMissingFileError(error)) {
            throw error;
        }
    }
    if (raw !== null) {
        try {
            return await createKeyPairSignerFromBytes(parseKeyPairBytes(raw));
        } catch (error) {
            throw new Error(`invalid scripts/driver-keypair.json: ${errorMessage(error)}`);
        }
    }
    const keyPair = await generateKeyPair(true);
    await writeKeyPair(keyPair, fileURLToPath(DRIVER_KEYPAIR_URL));
    console.warn(
        "warning: generated scripts/driver-keypair.json; never commit this keypair (driver-keypair.json must be gitignored)",
    );
    return await createSignerFromKeyPair(keyPair);
}

/**
 * Sign and send the provenance memo on devnet with the dedicated driver
 * keypair, wait for confirmation, then write fixtures/provenance-proof.json
 * so the UI can load the proof without touching the chain.
 *
 * @param record provenance record to encode into the memo
 * @returns the base58 transaction signature and the absolute proof file path
 * @throws when the keypair is invalid, the RPC call fails, the transaction
 * fails on chain, or confirmation does not land within 30 seconds
 */
export async function writeRecord(
    record: ProvenanceRecord,
): Promise<{ signature: string; proofPath: string }> {
    const driver = await loadOrCreateDriver();
    console.log(`driver: ${driver.address}`);

    const memo = await encodeMemo(record);
    const rpc = createSolanaRpc(RPC_URL);
    const { value: blockhashLifetime } = await rpc.getLatestBlockhash().send();

    const memoInstruction = {
        programAddress: address(MEMO_PROGRAM_ID),
        data: new TextEncoder().encode(memo),
    };
    const message = pipe(
        createTransactionMessage({ version: 0 }),
        (tx) => setTransactionMessageFeePayerSigner(driver, tx),
        (tx) => setTransactionMessageLifetimeUsingBlockhash(blockhashLifetime, tx),
        (tx) => appendTransactionMessageInstructions([memoInstruction], tx),
    );

    const signed = await partiallySignTransactionMessageWithSigners(message);
    const wireTransaction = getBase64EncodedWireTransaction(signed);
    const signature = await rpc.sendTransaction(wireTransaction, { encoding: "base64" }).send();

    const deadline = Date.now() + CONFIRM_TIMEOUT_MS;
    while (true) {
        const statuses = await rpc
            .getSignatureStatuses([signature], { searchTransactionHistory: true })
            .send();
        const status = statuses.value[0] ?? null;
        if (status !== null) {
            if (status.err !== null) {
                throw new Error(
                    `transaction failed on chain (signature ${signature}): ${describeChainError(status.err)}`,
                );
            }
            const settled =
                status.confirmationStatus === "confirmed" ||
                status.confirmationStatus === "finalized";
            if (settled) {
                break;
            }
        }
        if (Date.now() >= deadline) {
            throw new Error(
                `confirmation timed out after 30 seconds (signature ${signature}); the transaction may still land`,
            );
        }
        await sleep(CONFIRM_POLL_MS);
    }

    const proof: ProvenanceProof = {
        signature,
        memo,
        record,
        cluster: CLUSTER,
        writtenAt: Date.now(),
    };
    const proofPath = fileURLToPath(PROOF_URL);
    await mkdir(dirname(proofPath), { recursive: true });
    await writeFile(proofPath, `${JSON.stringify(proof, null, 2)}\n`, "utf8");

    return { signature, proofPath };
}

async function main(): Promise<void> {
    const record: ProvenanceRecord = {
        marketId: "mkt-ars-che-1",
        outcome: "YES",
        source: "sideline-demo",
        timestamp: Date.now(),
        priorHash: GENESIS_HASH,
    };
    const { signature, proofPath } = await writeRecord(record);
    console.log(`signature: ${signature}`);
    console.log(`explorer: ${explorerTxUrl(signature)}`);
    console.log(`proof: ${proofPath}`);
}

/**
 * True when this file is the process entry. Never run under the test runner;
 * this standalone script is not imported by the app, so any other invocation
 * is a direct run (vite-node does not keep the script path in argv).
 */
function isDirectRun(): boolean {
    return process.env.VITEST === undefined;
}

if (isDirectRun()) {
    main().catch((error: unknown) => {
        console.error(`record-provenance failed: ${errorMessage(error)}`);
        process.exitCode = 1;
    });
}
