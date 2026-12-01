import { MEMO_PREFIX, parseMemo, recordHash } from "./provenance";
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

const ENCODING_TAGS = new Set(["base64", "base58", "utf8", "json", "jsonParsed"]);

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
            { encoding: "json", maxSupportedTransactionVersion: 0 },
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

function readInstructionData(instr: Record<string, unknown>): string | null {
    const data = instr.data;
    if (typeof data === "string" && data.length > 0) {
        return data;
    }
    if (Array.isArray(data)) {
        for (const part of data) {
            if (typeof part === "string" && part.length > 0 && !ENCODING_TAGS.has(part)) {
                return part;
            }
        }
    }
    return null;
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
    const data = readInstructionData(instr);
    if (data === null) {
        return null;
    }
    const decoded = base64ToUtf8(data);
    if (decoded !== null && decoded.includes(MEMO_PREFIX)) {
        return decoded;
    }
    if (data.includes(MEMO_PREFIX)) {
        return data;
    }
    return decoded;
}

function collectInstructions(result: Record<string, unknown>): unknown[] {
    const collected: unknown[] = [];
    const transaction = asRecord(result.transaction);
    const message = transaction === null ? null : asRecord(transaction.message);
    if (message !== null && Array.isArray(message.instructions)) {
        collected.push(...message.instructions);
    }
    const meta = asRecord(result.meta);
    const innerGroups = meta === null ? null : meta.innerInstructions;
    if (Array.isArray(innerGroups)) {
        for (const group of innerGroups) {
            const groupRecord = asRecord(group);
            if (groupRecord !== null && Array.isArray(groupRecord.instructions)) {
                collected.push(...groupRecord.instructions);
            }
        }
    }
    return collected;
}

function findMemoInstruction(result: Record<string, unknown>): Record<string, unknown> | null {
    for (const entry of collectInstructions(result)) {
        const instr = asRecord(entry);
        if (instr !== null && instr.programId === MEMO_PROGRAM_ID) {
            return instr;
        }
    }
    return null;
}

async function localChecks(memo: string | null, prevHash: string | null): Promise<VerifyCheck[]> {
    const checks: VerifyCheck[] = [];
    if (memo === null) {
        checks.push({
            name: "memo parses",
            passed: false,
            detail: "memo instruction data could not be decoded",
        });
        checks.push({
            name: "record hash matches",
            passed: false,
            detail: "not evaluated because the memo is unavailable",
        });
        checks.push({
            name: "chain link",
            passed: false,
            detail: "not evaluated because the memo is unavailable",
        });
        return checks;
    }
    const parsed = parseMemo(memo);
    if (!parsed.ok) {
        checks.push({ name: "memo parses", passed: false, detail: parsed.error });
        checks.push({
            name: "record hash matches",
            passed: false,
            detail: "not evaluated because memo parsing failed",
        });
        checks.push({
            name: "chain link",
            passed: false,
            detail: "not evaluated because memo parsing failed",
        });
        return checks;
    }
    const record = parsed.record;
    checks.push({
        name: "memo parses",
        passed: true,
        detail: `parsed record for market ${record.marketId}`,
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
        checks.push({ name: "chain link", passed: true, detail: "genesis (no prior record)" });
    } else {
        const linked = record.priorHash === prevHash;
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
 * Verify a provenance memo entirely locally: parse it, recompute the record
 * hash, and check the prior hash chain link.
 *
 * @param memo Raw memo string to verify.
 * @param prevHash Hash of the previous record, or null for the genesis record.
 * @returns Verification result with per check details and no explorer URL.
 */
export async function verifyLocal(memo: string, prevHash: string | null): Promise<VerifyResult> {
    const checks = await localChecks(memo, prevHash);
    return { ok: checks.every((check) => check.passed), checks, explorerUrl: null };
}

/**
 * Verify a provenance memo by fetching its transaction from the cluster,
 * decoding the memo instruction, and running the local checks on it.
 *
 * @param signature Transaction signature to fetch and verify.
 * @param prevHash Hash of the previous record, or null for the genesis record.
 * @returns Verification result including the explorer URL for the signature.
 */
export async function verifyOnchain(
    signature: string,
    prevHash: string | null,
): Promise<VerifyResult> {
    const explorerUrl = explorerTxUrl(signature);
    const checks: VerifyCheck[] = [];
    const finish = (): VerifyResult => {
        checks.push({ name: "explorer", passed: true, detail: explorerUrl });
        return { ok: checks.every((check) => check.passed), checks, explorerUrl };
    };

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

    checks.push(...(await localChecks(memoFromInstruction(instruction), prevHash)));
    return finish();
}
