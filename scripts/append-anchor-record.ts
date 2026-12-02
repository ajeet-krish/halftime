// driver-keypair.json is gitignored; never commit private key material.
//
// Anchor appender: reads the memo proof from fixtures/provenance-proof.json,
// appends its record hash to the deployed resolution_record program's ChainHead
// account on devnet (initializing the head first when it does not exist), then
// writes fixtures/anchor-proof.json for the UI to load.
//
// Run with: npx vite-node scripts/append-anchor-record.ts
// The config module reads import.meta.env, so a Vite-aware runner is required.
// This file is never imported by anything, so it executes main() directly
// with no environment guard.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
    AccountRole,
    address,
    appendTransactionMessageInstructions,
    createKeyPairSignerFromBytes,
    createSolanaRpc,
    createTransactionMessage,
    getBase58Decoder,
    getBase64EncodedWireTransaction,
    getProgramDerivedAddress,
    getUtf8Encoder,
    partiallySignTransactionMessageWithSigners,
    pipe,
    setTransactionMessageFeePayerSigner,
    setTransactionMessageLifetimeUsingBlockhash,
    type Instruction,
    type KeyPairSigner,
} from "@solana/kit";

import type { ProvenanceRecord } from "../src/data/source";
import { CLUSTER, RPC_URL, explorerTxUrl } from "../src/solana/config";
import { parseMemo, recordHash } from "../src/solana/provenance";
import { errorMessage, type ProvenanceProof } from "./provenanceWriter";

const PROGRAM_ID = address("3C8fSj3r2PsrNs7c62LkypaWrSc5qBJ4EkPVgoDGJoWF");
const SYSTEM_PROGRAM_ID = address("11111111111111111111111111111111");
/** base58 of Pubkey::default(): a zero authority means never initialized. */
const ZERO_PUBLIC_KEY = "11111111111111111111111111111111";

const DRIVER_KEYPAIR_URL = new URL("./driver-keypair.json", import.meta.url);
const PROOF_URL = new URL("../fixtures/provenance-proof.json", import.meta.url);
const ANCHOR_PROOF_URL = new URL("../fixtures/anchor-proof.json", import.meta.url);

const CONFIRM_TIMEOUT_MS = 30_000;
const CONFIRM_POLL_MS = 400;
const HEX_64 = /^[0-9a-f]{64}$/;
/** Anchor discriminator (8) + authority (32) + count (8) + last_hash (32). */
const CHAIN_HEAD_LAYOUT_BYTES = 80;

/** Parsed ChainHead account state. */
interface ChainHeadState {
    authorityBase58: string;
    count: bigint;
    lastHashHex: string;
}

/** Shape of fixtures/anchor-proof.json. */
interface AnchorProof {
    signature: string;
    pda: string;
    programId: string;
    count: number;
    lastHashHex: string;
    authorityBase58: string;
    cluster: typeof CLUSTER;
    writtenAt: number;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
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

function hexToBytes(hex: string): Uint8Array {
    if (!HEX_64.test(hex)) {
        throw new Error("record hash must be 64 lowercase hex characters");
    }
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
    let hex = "";
    for (const byte of bytes) {
        hex += byte.toString(16).padStart(2, "0");
    }
    return hex;
}

function base64ToBytes(value: string): Uint8Array {
    let binary: string;
    try {
        binary = atob(value);
    } catch (error) {
        throw new Error(`invalid base64 account data: ${errorMessage(error)}`);
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}

/**
 * Anchor instruction discriminator: the first 8 bytes of
 * sha256("global:<name>").
 *
 * @param instructionName Anchor instruction name, e.g. "append_record"
 * @returns the 8 discriminator bytes
 */
async function anchorDiscriminator(instructionName: string): Promise<Uint8Array> {
    const nameBytes = new TextEncoder().encode(`global:${instructionName}`);
    const digest = await crypto.subtle.digest("SHA-256", nameBytes);
    return new Uint8Array(digest).slice(0, 8);
}

function parseChainHead(bytes: Uint8Array): ChainHeadState {
    if (bytes.length !== CHAIN_HEAD_LAYOUT_BYTES) {
        throw new Error(
            `chain head account has ${bytes.length} bytes, expected exactly ${CHAIN_HEAD_LAYOUT_BYTES}`,
        );
    }
    return {
        authorityBase58: getBase58Decoder().decode(bytes.subarray(8, 40)),
        count: new DataView(bytes.buffer, bytes.byteOffset + 40, 8).getBigUint64(0, true),
        lastHashHex: bytesToHex(bytes.subarray(48, 80)),
    };
}

function parseProof(raw: string): ProvenanceProof {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("provenance proof must be a JSON object");
    }
    const proof = parsed as Record<string, unknown>;
    if (typeof proof.signature !== "string" || proof.signature.length === 0) {
        throw new Error("provenance proof is missing its transaction signature");
    }
    if (typeof proof.memo !== "string" || proof.memo.length === 0) {
        throw new Error("provenance proof is missing its memo");
    }
    if (proof.cluster !== CLUSTER) {
        throw new Error(`provenance proof cluster must be ${CLUSTER}`);
    }
    if (typeof proof.writtenAt !== "number") {
        throw new Error("provenance proof is missing its writtenAt timestamp");
    }
    const recordValue: unknown = proof.record;
    if (typeof recordValue !== "object" || recordValue === null || Array.isArray(recordValue)) {
        throw new Error("provenance proof is missing its record");
    }
    const record = recordValue as Record<string, unknown>;
    if (
        typeof record.marketId !== "string" ||
        typeof record.outcome !== "string" ||
        typeof record.source !== "string" ||
        typeof record.priorHash !== "string" ||
        typeof record.timestamp !== "number" ||
        !Number.isInteger(record.timestamp)
    ) {
        throw new Error("provenance proof record has malformed fields");
    }
    const provenanceRecord: ProvenanceRecord = {
        marketId: record.marketId,
        outcome: record.outcome,
        source: record.source,
        timestamp: record.timestamp,
        priorHash: record.priorHash,
    };
    return {
        signature: proof.signature,
        memo: proof.memo,
        record: provenanceRecord,
        cluster: CLUSTER,
        writtenAt: proof.writtenAt,
    };
}

async function loadDriver(): Promise<KeyPairSigner> {
    let raw: string;
    try {
        raw = await readFile(DRIVER_KEYPAIR_URL, "utf8");
    } catch (error) {
        if (isMissingFileError(error)) {
            throw new Error(
                "scripts/driver-keypair.json is missing; run scripts/record-provenance.ts first",
            );
        }
        throw error;
    }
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
    try {
        return await createKeyPairSignerFromBytes(bytes);
    } catch (error) {
        throw new Error(`invalid scripts/driver-keypair.json: ${errorMessage(error)}`);
    }
}

async function main(): Promise<void> {
    const proof = parseProof(await readFile(PROOF_URL, "utf8"));
    const hashHex = await recordHash(proof.record);
    const recordHashBytes = hexToBytes(hashHex);

    const parsedMemo = parseMemo(proof.memo);
    if (!parsedMemo.ok) {
        throw new Error(`provenance memo does not parse: ${parsedMemo.error}`);
    }
    if (parsedMemo.recordHash !== hashHex) {
        throw new Error(
            `memo recordHash ${parsedMemo.recordHash} does not match recomputed hash ${hashHex}`,
        );
    }

    const driver = await loadDriver();
    console.log(`driver: ${driver.address}`);

    const [pda] = await getProgramDerivedAddress({
        programAddress: PROGRAM_ID,
        seeds: [getUtf8Encoder().encode("chain_head")],
    });
    console.log(`chain head: ${pda}`);

    const rpc = createSolanaRpc(RPC_URL);
    const readChainHead = async (): Promise<ChainHeadState | null> => {
        const { value: info } = await rpc
            .getAccountInfo(pda, { encoding: "base64", commitment: "confirmed" })
            .send();
        if (info === null) {
            return null;
        }
        return parseChainHead(base64ToBytes(info.data[0]));
    };

    const before = await readChainHead();
    let needsInitialize: boolean;
    if (before === null || before.authorityBase58 === ZERO_PUBLIC_KEY) {
        needsInitialize = true;
    } else if (before.authorityBase58 !== driver.address) {
        throw new Error(
            `chain head authority ${before.authorityBase58} does not match driver ${driver.address}`,
        );
    } else {
        needsInitialize = false;
    }
    console.log(
        needsInitialize
            ? "initialize: chain head needs initialization before appending"
            : "initialize: chain head already initialized",
    );

    const instructions: Instruction[] = [];
    if (needsInitialize) {
        instructions.push({
            programAddress: PROGRAM_ID,
            accounts: [
                { address: driver.address, role: AccountRole.WRITABLE_SIGNER },
                { address: pda, role: AccountRole.WRITABLE },
                { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
            ],
            data: await anchorDiscriminator("initialize"),
        });
    }
    instructions.push({
        programAddress: PROGRAM_ID,
        accounts: [
            { address: pda, role: AccountRole.WRITABLE },
            { address: driver.address, role: AccountRole.READONLY_SIGNER },
        ],
        data: concatBytes(await anchorDiscriminator("append_record"), recordHashBytes),
    });

    const { value: blockhashLifetime } = await rpc.getLatestBlockhash().send();
    const message = pipe(
        createTransactionMessage({ version: 0 }),
        (tx) => setTransactionMessageFeePayerSigner(driver, tx),
        (tx) => setTransactionMessageLifetimeUsingBlockhash(blockhashLifetime, tx),
        (tx) => appendTransactionMessageInstructions(instructions, tx),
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

    const after = await readChainHead();
    if (after === null) {
        throw new Error("chain head account is missing after a confirmed append");
    }
    const expectedCount = (before?.count ?? 0n) + 1n;
    if (after.count !== expectedCount) {
        throw new Error(`chain head count is ${after.count}, expected ${expectedCount}`);
    }
    if (after.lastHashHex !== hashHex) {
        throw new Error(`chain head last hash is ${after.lastHashHex}, expected ${hashHex}`);
    }
    if (after.authorityBase58 !== driver.address) {
        throw new Error(
            `chain head authority is ${after.authorityBase58}, expected driver ${driver.address}`,
        );
    }

    const anchorProof: AnchorProof = {
        signature,
        pda,
        programId: PROGRAM_ID,
        count: Number(after.count),
        lastHashHex: after.lastHashHex,
        authorityBase58: after.authorityBase58,
        cluster: CLUSTER,
        writtenAt: Date.now(),
    };
    const proofPath = fileURLToPath(ANCHOR_PROOF_URL);
    await mkdir(dirname(proofPath), { recursive: true });
    await writeFile(proofPath, `${JSON.stringify(anchorProof, null, 2)}\n`, "utf8");

    console.log(`signature: ${signature}`);
    console.log(`explorer: ${explorerTxUrl(signature)}`);
    console.log(`count: ${after.count}`);
    console.log(`last hash: ${after.lastHashHex}`);
    console.log(`authority: ${after.authorityBase58}`);
    console.log(`proof: ${proofPath}`);
}

main().catch((error: unknown) => {
    console.error(`append-anchor-record failed: ${errorMessage(error)}`);
    process.exitCode = 1;
});
