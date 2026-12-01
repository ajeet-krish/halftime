import type { ProvenanceRecord } from "../data/source";
import { GENESIS_HASH, MEMO_PREFIX, chainLink, parseMemo, recordHash } from "./provenance";
import { MEMO_PROGRAM_ID, RPC_URL, explorerTxUrl } from "./config";

/** Outcome of a single verification step. */
export interface VerifyCheck {
    /** Short check name. */
    name: string;
    /** Whether the check passed. */
    passed: boolean;
    /** Evidence for a pass or the failure reason. */
    detail: string;
}

/** Outcome of one provenance verification run. */
export interface VerifyResult {
    /** True when every check passed. */
    ok: boolean;
    /** Checks in the order they were evaluated. */
    checks: VerifyCheck[];
    /** Explorer link for the verified transaction, null for local only runs. */
    explorerUrl: string | null;
}

type FetchOutcome = { ok: true; transaction: unknown } | { ok: false; detail: string };

const ENCODING_TAGS = new Set(["base64", "base58", "utf8", "utf-8", "json", "jsonParsed"]);

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const BASE58_INDEX: ReadonlyMap<string, number> = new Map<string, number>(
    Array.from(BASE58_ALPHABET, (char, index): [string, number] => [char, index]),
);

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

async function fetchTransaction(signature: string): Promise<FetchOutcome> {
    try {
        const transaction = await rpcCall("getTransaction", [
            signature,
            { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 },
        ]);
        return { ok: true, transaction };
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return { ok: false, detail };
    }
}

function base64ToUtf8(base64: string): string | null {
    const cleaned = base64.replace(/\s+/g, "");
    try {
        const bytes = Uint8Array.from(atob(cleaned), (c) => c.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
}

function base58Decode(value: string): Uint8Array | null {
    let leading = 0;
    while (leading < value.length && value.charAt(leading) === "1") {
        leading++;
    }
    const bytes: number[] = [];
    for (let i = leading; i < value.length; i++) {
        const digit = BASE58_INDEX.get(value.charAt(i));
        if (digit === undefined) {
            return null;
        }
        let carry = digit;
        for (let j = 0; j < bytes.length; j++) {
            carry += bytes[j] * 58;
            bytes[j] = carry & 0xff;
            carry >>= 8;
        }
        while (carry > 0) {
            bytes.push(carry & 0xff);
            carry >>= 8;
        }
    }
    const out = new Uint8Array(leading + bytes.length);
    for (let i = 0; i < bytes.length; i++) {
        out[leading + i] = bytes[bytes.length - 1 - i];
    }
    return out;
}

function base58ToUtf8(value: string): string | null {
    const bytes = base58Decode(value);
    if (bytes === null) {
        return null;
    }
    return new TextDecoder().decode(bytes);
}

function decodeTagged(tag: string, value: string): string | null {
    if (tag === "base64") {
        return base64ToUtf8(value);
    }
    if (tag === "base58") {
        return base58ToUtf8(value);
    }
    return value;
}

function decodeDataString(value: string): string | null {
    if (value.includes(MEMO_PREFIX)) {
        return value;
    }
    const fromBase64 = base64ToUtf8(value);
    if (fromBase64 !== null && fromBase64.includes(MEMO_PREFIX)) {
        return fromBase64;
    }
    const fromBase58 = base58ToUtf8(value);
    if (fromBase58 !== null && fromBase58.includes(MEMO_PREFIX)) {
        return fromBase58;
    }
    return fromBase64 !== null ? fromBase64 : fromBase58;
}

function memoFromInstruction(instr: Record<string, unknown>): string | null {
    const parsed = instr.parsed;
    if (typeof parsed === "string" && parsed.length > 0) {
        return parsed;
    }
    const parsedRecord = asRecord(parsed);
    if (parsedRecord !== null) {
        const values = Object.values(parsedRecord).filter(
            (value): value is string => typeof value === "string" && value.length > 0,
        );
        const withPrefix = values.find((value) => value.includes(MEMO_PREFIX));
        if (withPrefix !== undefined) {
            return withPrefix;
        }
        if (values.length > 0) {
            return values[0];
        }
    }
    const data = instr.data;
    if (typeof data === "string" && data.length > 0) {
        return decodeDataString(data);
    }
    if (Array.isArray(data)) {
        const first = data[0];
        const second = data[1];
        if (
            typeof first === "string" &&
            first.length > 0 &&
            typeof second === "string" &&
            ENCODING_TAGS.has(second)
        ) {
            return decodeTagged(second, first);
        }
        for (const part of data) {
            if (typeof part === "string" && part.length > 0 && !ENCODING_TAGS.has(part)) {
                return decodeDataString(part);
            }
        }
    }
    return null;
}

function accountKeys(result: Record<string, unknown>): unknown[] {
    const transaction = asRecord(result.transaction);
    const message = transaction === null ? null : asRecord(transaction.message);
    if (message !== null && Array.isArray(message.accountKeys)) {
        return message.accountKeys;
    }
    return [];
}

function instructionProgramId(
    result: Record<string, unknown>,
    instr: Record<string, unknown>,
): string | null {
    if (typeof instr.programId === "string") {
        return instr.programId;
    }
    if (typeof instr.programIdIndex === "number") {
        const entry = accountKeys(result)[instr.programIdIndex];
        if (typeof entry === "string") {
            return entry;
        }
        const entryRecord = asRecord(entry);
        if (entryRecord !== null && typeof entryRecord.pubkey === "string") {
            return entryRecord.pubkey;
        }
    }
    return null;
}

function collectInstructions(result: Record<string, unknown>): Record<string, unknown>[] {
    const collected: Record<string, unknown>[] = [];
    const transaction = asRecord(result.transaction);
    const message = transaction === null ? null : asRecord(transaction.message);
    if (message !== null && Array.isArray(message.instructions)) {
        for (const entry of message.instructions) {
            const instr = asRecord(entry);
            if (instr !== null) {
                collected.push(instr);
            }
        }
    }
    const meta = asRecord(result.meta);
    const innerGroups = meta === null ? null : meta.innerInstructions;
    if (Array.isArray(innerGroups)) {
        for (const group of innerGroups) {
            const groupRecord = asRecord(group);
            if (groupRecord !== null && Array.isArray(groupRecord.instructions)) {
                for (const entry of groupRecord.instructions) {
                    const instr = asRecord(entry);
                    if (instr !== null) {
                        collected.push(instr);
                    }
                }
            }
        }
    }
    return collected;
}

function findMemoInstruction(result: Record<string, unknown>): Record<string, unknown> | null {
    for (const instr of collectInstructions(result)) {
        if (instructionProgramId(result, instr) === MEMO_PROGRAM_ID) {
            return instr;
        }
    }
    return null;
}

async function localChecks(
    memo: string | null,
    expected: ProvenanceRecord,
    prevHash: string | null,
): Promise<VerifyCheck[]> {
    const checks: VerifyCheck[] = [];
    if (memo === null) {
        checks.push({
            name: "memo parses",
            passed: false,
            detail: "memo instruction data could not be decoded",
        });
        const skipped = "not evaluated because the memo is unavailable";
        checks.push({ name: "memo matches record", passed: false, detail: skipped });
        checks.push({ name: "record hash matches", passed: false, detail: skipped });
        checks.push({ name: "chain link", passed: false, detail: skipped });
        return checks;
    }
    const parsed = parseMemo(memo);
    if (!parsed.ok) {
        checks.push({ name: "memo parses", passed: false, detail: parsed.error });
        const skipped = "not evaluated because memo parsing failed";
        checks.push({ name: "memo matches record", passed: false, detail: skipped });
        checks.push({ name: "record hash matches", passed: false, detail: skipped });
        checks.push({ name: "chain link", passed: false, detail: skipped });
        return checks;
    }
    const record = parsed.record;
    checks.push({
        name: "memo parses",
        passed: true,
        detail: `parsed record for market ${record.marketId}`,
    });

    const mismatches: string[] = [];
    if (record.marketId !== expected.marketId) {
        mismatches.push(`marketId expected ${expected.marketId}, got ${record.marketId}`);
    }
    if (record.outcome !== expected.outcome) {
        mismatches.push(`outcome expected ${expected.outcome}, got ${record.outcome}`);
    }
    if (record.source !== expected.source) {
        mismatches.push(`source expected ${expected.source}, got ${record.source}`);
    }
    if (record.timestamp !== expected.timestamp) {
        mismatches.push(`timestamp expected ${expected.timestamp}, got ${record.timestamp}`);
    }
    if (record.priorHash !== expected.priorHash) {
        mismatches.push(`priorHash expected ${expected.priorHash}, got ${record.priorHash}`);
    }
    const matchesRecord = mismatches.length === 0;
    checks.push({
        name: "memo matches record",
        passed: matchesRecord,
        detail: matchesRecord
            ? "all five fields match the displayed record"
            : `field mismatch: ${mismatches.join("; ")}`,
    });

    const recomputed = await recordHash(record);
    const hashMatches = recomputed.toLowerCase() === parsed.recordHash.toLowerCase();
    checks.push({
        name: "record hash matches",
        passed: hashMatches,
        detail: hashMatches
            ? `hash ${recomputed}`
            : `expected ${parsed.recordHash} but recomputed ${recomputed}`,
    });

    if (prevHash === null) {
        const genesis = record.priorHash === GENESIS_HASH;
        checks.push({
            name: "chain link",
            passed: genesis,
            detail: genesis
                ? "prior hash is the genesis value"
                : `expected genesis priorHash, got ${record.priorHash.slice(0, 8)}`,
        });
    } else {
        const linked = await chainLink(prevHash, record);
        checks.push({
            name: "chain link",
            passed: linked,
            detail: linked
                ? "prior hash matches the previous record"
                : `prior hash ${record.priorHash} does not match ${prevHash}`,
        });
    }
    return checks;
}

/**
 * Verify a provenance memo entirely locally: confirm it parses, matches the
 * displayed record field for field, recomputes the record hash, and checks the
 * prior hash chain link.
 *
 * @param memo Raw memo string to verify.
 * @param expected The displayed record the memo must match.
 * @param prevHash Hash of the previous record, or null for the genesis record.
 * @returns Verification result with per check details and no explorer URL.
 */
export async function verifyLocal(
    memo: string,
    expected: ProvenanceRecord,
    prevHash: string | null,
): Promise<VerifyResult> {
    const checks = await localChecks(memo, expected, prevHash);
    return { ok: checks.every((check) => check.passed), checks, explorerUrl: null };
}

/**
 * Verify a provenance memo by fetching its transaction from the cluster in
 * jsonParsed encoding, extracting the memo instruction, and running the local
 * checks against the displayed record.
 *
 * @param signature Transaction signature to fetch and verify.
 * @param expected The displayed record the memo must match.
 * @param prevHash Hash of the previous record, or null for the genesis record.
 * @returns Verification result including the explorer URL for the signature.
 */
export async function verifyOnchain(
    signature: string,
    expected: ProvenanceRecord,
    prevHash: string | null,
): Promise<VerifyResult> {
    const explorerUrl = explorerTxUrl(signature);
    const checks: VerifyCheck[] = [];
    const finish = (): VerifyResult => ({
        ok: checks.every((check) => check.passed),
        checks,
        explorerUrl,
    });

    const fetched = await fetchTransaction(signature);
    if (!fetched.ok) {
        checks.push({ name: "rpc reachable", passed: false, detail: fetched.detail });
        return finish();
    }
    const transaction = fetched.transaction;
    if (transaction === null || transaction === undefined) {
        checks.push({
            name: "transaction found",
            passed: false,
            detail: "transaction not found on cluster",
        });
        return finish();
    }
    checks.push({ name: "transaction found", passed: true, detail: `found signature ${signature}` });

    const transactionRecord = asRecord(transaction);
    const instruction =
        transactionRecord === null ? null : findMemoInstruction(transactionRecord);
    if (instruction === null) {
        checks.push({
            name: "memo program",
            passed: false,
            detail: `no instruction for memo program ${MEMO_PROGRAM_ID}`,
        });
        return finish();
    }
    checks.push({
        name: "memo program",
        passed: true,
        detail: `instruction from memo program ${MEMO_PROGRAM_ID}`,
    });

    checks.push(...(await localChecks(memoFromInstruction(instruction), expected, prevHash)));
    return finish();
}
