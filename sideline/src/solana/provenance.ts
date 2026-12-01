import type { ProvenanceRecord } from "../data/source";

/** Schema version for provenance memo payloads. */
export const PROVENANCE_SCHEMA_VERSION = 1;

/** Prefix for all Sideline provenance memos. */
export const MEMO_PREFIX = "sideline:v1:";

/** Genesis prior hash: 64 zeros. */
export const GENESIS_HASH = "0".repeat(64);

const HEX_64 = /^[0-9a-f]{64}$/;

/** Quote a string as a compact JSON string literal. */
function jsonString(value: string): string {
    return JSON.stringify(value);
}

/**
 * Canonical JSON for a provenance record: compact, no whitespace, keys in
 * lexicographic order (marketId, outcome, priorHash, source, timestamp).
 */
export function canonicalJson(r: ProvenanceRecord): string {
    return (
        '{"marketId":' + jsonString(r.marketId) +
        ',"outcome":' + jsonString(r.outcome) +
        ',"priorHash":' + jsonString(r.priorHash) +
        ',"source":' + jsonString(r.source) +
        ',"timestamp":' + String(r.timestamp) +
        "}"
    );
}

/**
 * Compact JSON with lexicographically sorted keys and no whitespace.
 * Numbers render as plain decimal (integers stay integers).
 */
function canonicalStringify(payload: Record<string, string | number>): string {
    const keys = Object.keys(payload).sort();
    const parts = keys.map((key) => {
        const value = payload[key];
        const encoded = typeof value === "number" ? String(value) : jsonString(value);
        return jsonString(key) + ":" + encoded;
    });
    return "{" + parts.join(",") + "}";
}

/** Lowercase hex encoding of a SHA-256 digest. */
function bytesToHex(buffer: ArrayBuffer): string {
    const view = new Uint8Array(buffer);
    let hex = "";
    for (let i = 0; i < view.length; i++) {
        hex += view[i].toString(16).padStart(2, "0");
    }
    return hex;
}

/**
 * Build the canonical hash payload for a record: the record fields plus
 * schemaVersion, keys sorted lexicographically.
 */
function hashPayload(r: ProvenanceRecord): Record<string, string | number> {
    return {
        marketId: r.marketId,
        outcome: r.outcome,
        priorHash: r.priorHash,
        schemaVersion: PROVENANCE_SCHEMA_VERSION,
        source: r.source,
        timestamp: r.timestamp,
    };
}

/**
 * SHA-256 of the canonical JSON of the schema-versioned payload, as
 * 64 lowercase hex characters.
 */
export async function recordHash(r: ProvenanceRecord): Promise<string> {
    const canonical = canonicalStringify(hashPayload(r));
    const bytes = new TextEncoder().encode(canonical);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return bytesToHex(digest);
}

/**
 * Encode a record as a memo string: MEMO_PREFIX followed by the compact
 * sorted payload (including the freshly computed recordHash).
 */
export async function encodeMemo(r: ProvenanceRecord): Promise<string> {
    const hash = await recordHash(r);
    const payload: Record<string, string | number> = {
        marketId: r.marketId,
        outcome: r.outcome,
        priorHash: r.priorHash,
        recordHash: hash,
        schemaVersion: PROVENANCE_SCHEMA_VERSION,
        source: r.source,
        timestamp: r.timestamp,
    };
    return MEMO_PREFIX + canonicalStringify(payload);
}

/**
 * Parse a provenance memo produced by encodeMemo. Returns the reconstructed
 * record and its recordHash on success, or a reason string on failure.
 */
export function parseMemo(
    memo: string,
):
    | { ok: true; record: ProvenanceRecord; recordHash: string }
    | { ok: false; error: string } {
    if (!memo.startsWith(MEMO_PREFIX)) {
        return { ok: false, error: "memo does not start with the Sideline provenance prefix" };
    }
    const body = memo.slice(MEMO_PREFIX.length);
    let parsed: unknown;
    try {
        parsed = JSON.parse(body);
    } catch {
        return { ok: false, error: "memo body is not valid JSON" };
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return { ok: false, error: "memo body is not a JSON object" };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.schemaVersion !== PROVENANCE_SCHEMA_VERSION) {
        return { ok: false, error: "unsupported schemaVersion" };
    }
    if (typeof obj.marketId !== "string") {
        return { ok: false, error: "marketId must be a string" };
    }
    if (typeof obj.outcome !== "string") {
        return { ok: false, error: "outcome must be a string" };
    }
    if (typeof obj.source !== "string") {
        return { ok: false, error: "source must be a string" };
    }
    if (typeof obj.timestamp !== "number" || !Number.isInteger(obj.timestamp)) {
        return { ok: false, error: "timestamp must be an integer" };
    }
    if (typeof obj.priorHash !== "string" || !HEX_64.test(obj.priorHash)) {
        return { ok: false, error: "priorHash must be 64 lowercase hex characters" };
    }
    if (typeof obj.recordHash !== "string" || !HEX_64.test(obj.recordHash)) {
        return { ok: false, error: "recordHash must be 64 lowercase hex characters" };
    }
    const record: ProvenanceRecord = {
        marketId: obj.marketId,
        outcome: obj.outcome,
        source: obj.source,
        timestamp: obj.timestamp,
        priorHash: obj.priorHash,
    };
    return { ok: true, record, recordHash: obj.recordHash };
}

/**
 * True when the record's priorHash links to the given previous hash,
 * letting the caller walk the chain.
 */
export async function chainLink(prevHash: string, r: ProvenanceRecord): Promise<boolean> {
    return r.priorHash === prevHash;
}
