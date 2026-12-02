import type { ProvenanceRecord } from "../data/source";
import { CLUSTER, RPC_URL } from "./config";
import { recordHash } from "./provenance";

/**
 * ChainHead PDA address, empty until scripts/append-anchor-record.ts writes
 * the derived address into fixtures/anchor-proof.json. The UI reads the pda
 * from that proof file and passes it to fetchChainHead and
 * verifyAnchorAgainstRecord instead of relying on this constant.
 */
export const CHAIN_HEAD_PDA = "";

/** Decoded ChainHead PDA contents. */
export interface ChainHeadView {
    /** PDA authority pubkey, base58 encoded. */
    authorityBase58: string;
    /** Number of records the head has absorbed. */
    count: bigint;
    /** Last recorded hash, 64 lowercase hex characters. */
    lastHashHex: string;
    /** The PDA address these values were read from. */
    pdaBase58: string;
}

/** Outcome of a single Anchor verification step. */
export interface AnchorVerifyCheck {
    /** Short check name. */
    name: string;
    /** Whether the check passed. */
    passed: boolean;
    /** Evidence for a pass or the failure reason. */
    detail: string;
}

/** Outcome of one Anchor against memo verification run. */
export interface AnchorVerifyResult {
    /** True when every check passed. */
    ok: boolean;
    /** Checks in the order they were evaluated. */
    checks: AnchorVerifyCheck[];
    /** Explorer link for the ChainHead account, null when no pda was given. */
    explorerUrl: string | null;
}

/** ChainHead account layout: 8 discriminator + 32 authority + 8 count + 32 hash. */
const CHAIN_HEAD_ACCOUNT_SIZE = 80;
const AUTHORITY_OFFSET = 8;
const AUTHORITY_SIZE = 32;
const COUNT_OFFSET = 40;
const LAST_HASH_OFFSET = 48;
const LAST_HASH_SIZE = 32;

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function asRecord(value: unknown): Record<string, unknown> | null {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    return null;
}

async function rpcCall(method: string, params: unknown[]): Promise<unknown> {
    const response = await fetch(RPC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (!response.ok) {
        throw new Error(`RPC HTTP ${response.status} ${response.statusText}`.trim());
    }
    const payload = asRecord(await response.json());
    if (payload === null) {
        throw new Error("RPC response was not a JSON object");
    }
    if (payload.error !== undefined && payload.error !== null) {
        const errorRecord = asRecord(payload.error);
        const message =
            errorRecord !== null && typeof errorRecord.message === "string"
                ? errorRecord.message
                : JSON.stringify(payload.error);
        throw new Error(`RPC error: ${message}`);
    }
    return payload.result;
}

function base64ToBytes(base64: string): Uint8Array {
    const cleaned = base64.replace(/\s+/g, "");
    return Uint8Array.from(atob(cleaned), (c) => c.charCodeAt(0));
}

function bytesToHex(bytes: Uint8Array): string {
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
}

/**
 * Encode raw bytes as base58 with the standard Bitcoin alphabet using
 * bigint division. Duplicated here because the client must not import
 * test helpers or @solana/kit for a 32 byte pubkey display.
 */
function base58Encode(bytes: Uint8Array): string {
    let zeros = 0;
    while (zeros < bytes.length && bytes[zeros] === 0) {
        zeros++;
    }
    let value = 0n;
    for (let i = zeros; i < bytes.length; i++) {
        value = (value << 8n) | BigInt(bytes[i]);
    }
    let out = "";
    while (value > 0n) {
        out = BASE58_ALPHABET.charAt(Number(value % 58n)) + out;
        value /= 58n;
    }
    return "1".repeat(zeros) + out;
}

/** Decode the 80 byte ChainHead account into a view. Throws on wrong length. */
function decodeChainHead(bytes: Uint8Array, pdaBase58: string): ChainHeadView {
    if (bytes.length !== CHAIN_HEAD_ACCOUNT_SIZE) {
        throw new Error(
            `ChainHead account data is ${bytes.length} bytes, expected ${CHAIN_HEAD_ACCOUNT_SIZE}`,
        );
    }
    const authority = bytes.slice(AUTHORITY_OFFSET, AUTHORITY_OFFSET + AUTHORITY_SIZE);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getBigUint64(COUNT_OFFSET, true);
    const lastHashHex = bytesToHex(
        bytes.slice(LAST_HASH_OFFSET, LAST_HASH_OFFSET + LAST_HASH_SIZE),
    ).toLowerCase();
    return {
        authorityBase58: base58Encode(authority),
        count,
        lastHashHex,
        pdaBase58,
    };
}

/**
 * Fetch and decode the ChainHead PDA via getAccountInfo (base64 encoding).
 * Returns null when the account does not exist. Throws only on RPC
 * transport errors and on account data that is not 80 bytes.
 *
 * @param pdaBase58 The ChainHead PDA address, normally read from
 * fixtures/anchor-proof.json (see CHAIN_HEAD_PDA).
 */
export async function fetchChainHead(pdaBase58: string): Promise<ChainHeadView | null> {
    const result = await rpcCall("getAccountInfo", [
        pdaBase58,
        { encoding: "base64", commitment: "confirmed" },
    ]);
    const wrapper = asRecord(result);
    if (wrapper === null) {
        throw new Error("getAccountInfo result was not a JSON object");
    }
    const value = wrapper.value;
    if (value === null || value === undefined) {
        return null;
    }
    const account = asRecord(value);
    if (account === null) {
        throw new Error("getAccountInfo value was not a JSON object");
    }
    const data: unknown = account.data;
    if (!Array.isArray(data) || data.length === 0) {
        throw new Error("ChainHead account data was not a base64 pair");
    }
    const payload: unknown = data[0];
    if (typeof payload !== "string") {
        throw new Error("ChainHead account data was not base64 encoded");
    }
    return decodeChainHead(base64ToBytes(payload), pdaBase58);
}

/**
 * Cross-check the Anchor chain head against the memo provenance record:
 * - chain head exists and count >= 1
 * - head.lastHashHex equals the recomputed recordHash(record)
 *   (byte-for-byte, case-insensitive)
 * - authority identity: when expectedAuthorityBase58 is given, the head
 *   authority must equal it exactly (base58 string equality); when it is
 *   omitted, the authority is only checked for a well formed pubkey shape
 *   (32 to 44 characters; decoding to 32 bytes is out of scope), which is
 *   a shape check only and proves nothing about who the authority is.
 *
 * RPC and decode failures become failed checks instead of throws, matching
 * the verify.ts result style.
 *
 * @param record The displayed provenance record to compare against.
 * @param pdaBase58 The ChainHead PDA address, normally read from
 * fixtures/anchor-proof.json (see CHAIN_HEAD_PDA).
 * @param expectedAuthorityBase58 Optional authority pubkey to bind the check
 * against, normally anchor.authorityBase58 from fixtures/anchor-proof.json.
 * When provided, the authority check compares exact strings instead of a
 * shape heuristic.
 * @returns Verification result with per check details and an account
 * explorer link when a pda was given.
 */
export async function verifyAnchorAgainstRecord(
    record: ProvenanceRecord,
    pdaBase58: string,
    expectedAuthorityBase58?: string,
): Promise<AnchorVerifyResult> {
    const checks: AnchorVerifyCheck[] = [];
    const explorerUrl =
        pdaBase58.length > 0
            ? `https://explorer.solana.com/address/${pdaBase58}?cluster=${CLUSTER}`
            : null;
    const finish = (): AnchorVerifyResult => ({
        ok: checks.every((check) => check.passed),
        checks,
        explorerUrl,
    });
    const skipped = "not evaluated because the chain head is unavailable";
    const authorityCheckName =
        expectedAuthorityBase58 !== undefined
            ? "authority matches expected"
            : "authority is well formed";

    let head: ChainHeadView | null;
    try {
        head = await fetchChainHead(pdaBase58);
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        checks.push({ name: "anchor account exists", passed: false, detail });
        checks.push({ name: "count recorded", passed: false, detail: skipped });
        checks.push({ name: "chain head matches memo record", passed: false, detail: skipped });
        checks.push({ name: authorityCheckName, passed: false, detail: skipped });
        return finish();
    }
    if (head === null) {
        checks.push({
            name: "anchor account exists",
            passed: false,
            detail: `no ChainHead account at ${pdaBase58}`,
        });
        checks.push({ name: "count recorded", passed: false, detail: skipped });
        checks.push({ name: "chain head matches memo record", passed: false, detail: skipped });
        checks.push({ name: authorityCheckName, passed: false, detail: skipped });
        return finish();
    }
    checks.push({
        name: "anchor account exists",
        passed: true,
        detail: `ChainHead account found at ${pdaBase58}`,
    });

    const countOk = head.count >= 1n;
    checks.push({
        name: "count recorded",
        passed: countOk,
        detail: countOk
            ? `count ${head.count}`
            : `count ${head.count} means no resolution has been recorded`,
    });

    const recomputed = await recordHash(record);
    const hashOk = recomputed.toLowerCase() === head.lastHashHex.toLowerCase();
    checks.push({
        name: "chain head matches memo record",
        passed: hashOk,
        detail: hashOk
            ? `chain head hash ${head.lastHashHex.slice(0, 8)} matches the recomputed record hash`
            : `expected ${recomputed.slice(0, 8)} but chain head has ${head.lastHashHex.slice(0, 8)}`,
    });

    const authority = head.authorityBase58;
    if (expectedAuthorityBase58 !== undefined) {
        const authorityOk = authority === expectedAuthorityBase58;
        checks.push({
            name: authorityCheckName,
            passed: authorityOk,
            detail: authorityOk
                ? `authority ${authority} matches the expected authority`
                : `authority ${authority} does not match expected ${expectedAuthorityBase58}`,
        });
    } else {
        const authorityOk = authority.length >= 32 && authority.length <= 44;
        checks.push({
            name: authorityCheckName,
            passed: authorityOk,
            detail: authorityOk
                ? `authority ${authority} is ${authority.length} characters (shape check only)`
                : `authority ${authority} is ${authority.length} characters, expected 32 to 44 (shape check only)`,
        });
    }
    return finish();
}
