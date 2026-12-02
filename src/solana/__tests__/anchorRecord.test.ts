/**
 * Tests for anchorRecord.ts: ChainHead PDA fetch and decode via
 * fetchChainHead, and the four check verifyAnchorAgainstRecord cross check
 * against the memo provenance record.
 *
 * The RPC is stubbed at the global fetch level with canned getAccountInfo
 * payloads (the same stub pattern as verify.test.ts), so the 80 byte layout
 * (disc 8 + authority 32 + count u64 LE + last_hash 32), the base64 decode,
 * and every failure path are exercised without network access.
 */
import { afterEach, describe, expect, test, vi } from "vitest";

import type { ProvenanceRecord } from "../../data/source";
import type { AnchorVerifyCheck, AnchorVerifyResult, ChainHeadView } from "../anchorRecord";
import { fetchChainHead, verifyAnchorAgainstRecord } from "../anchorRecord";
import { RPC_URL } from "../config";
import { GENESIS_HASH, recordHash } from "../provenance";

const PDA = "5Zf1J7x9Q2mKvR8pLcT4sWnYbH3dFgUaE6iZoXrMkPq";

const EXPECTED_CHECK_ORDER = [
    "anchor account exists",
    "count recorded",
    "chain head matches memo record",
    "authority is well formed",
];

const SKIPPED_DETAIL = "not evaluated because the chain head is unavailable";

/** Returns the named check or fails with the actual check list. */
function checkNamed(result: AnchorVerifyResult, name: string): AnchorVerifyCheck {
    const found = result.checks.find((check) => check.name === name);
    if (found === undefined) {
        const names = result.checks.map((check) => check.name).join(", ");
        throw new Error(`missing check "${name}", actual checks: ${names}`);
    }
    return found;
}

function genesisRecord(): ProvenanceRecord {
    return {
        marketId: "mkt-ars-che-1",
        outcome: "YES",
        source: "halftime-demo",
        timestamp: 1796154265290,
        priorHash: GENESIS_HASH,
    };
}

interface RecordedFetch {
    url: string;
    method: string | null;
    body: string | null;
}

type FetchHandler = (call: RecordedFetch) => Promise<Response>;

const fetchLog: RecordedFetch[] = [];

/** Replaces the global fetch with a typed handler and records each call. */
function stubFetch(handler: FetchHandler): void {
    vi.stubGlobal(
        "fetch",
        (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
            const url = input instanceof Request ? input.url : String(input);
            const rawBody = init === undefined ? undefined : init.body;
            const call: RecordedFetch = {
                url,
                method: init === undefined ? null : (init.method ?? null),
                body: typeof rawBody === "string" ? rawBody : null,
            };
            fetchLog.push(call);
            return handler(call);
        },
    );
}

function firstFetchCall(): RecordedFetch {
    const [call] = fetchLog;
    if (call === undefined) {
        throw new Error("expected fetch to be called at least once");
    }
    return call;
}

function parseFetchBody(call: RecordedFetch): { method?: unknown; params?: unknown } {
    if (call.body === null) {
        throw new Error("expected a JSON string body on the fetch call");
    }
    return JSON.parse(call.body) as { method?: unknown; params?: unknown };
}

afterEach(() => {
    vi.unstubAllGlobals();
    fetchLog.length = 0;
});

// Local base58 encoder (Bitcoin alphabet), pinned to known vectors so a
// broken helper cannot silently make the authority assertions pass for the
// wrong reason. anchorRecord.ts keeps its own copy module private.
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function base58Encode(bytes: Uint8Array): string {
    let leadingZeros = 0;
    while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
        leadingZeros++;
    }
    let value = 0n;
    for (let i = leadingZeros; i < bytes.length; i++) {
        value = value * 256n + BigInt(bytes[i]);
    }
    let encoded = "";
    while (value > 0n) {
        encoded = BASE58_ALPHABET.charAt(Number(value % 58n)) + encoded;
        value = value / 58n;
    }
    for (let i = 0; i < leadingZeros; i++) {
        encoded = "1" + encoded;
    }
    return encoded;
}

function hexToBytes(hex: string): Uint8Array {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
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

/**
 * Builds an 80 byte ChainHead account: arbitrary 8 byte discriminator,
 * 32 byte authority at offset 8, u64 little endian count at offset 40,
 * 32 byte last hash at offset 48.
 */
function buildChainHeadBytes(options: {
    authority: Uint8Array;
    count: bigint;
    lastHashHex: string;
}): Uint8Array {
    expect(options.authority).toHaveLength(32);
    expect(options.lastHashHex).toHaveLength(64);
    const bytes = new Uint8Array(80);
    bytes.set([0xde, 0xad, 0xbe, 0xef, 0xca, 0xfe, 0x00, 0x01], 0);
    bytes.set(options.authority, 8);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    view.setBigUint64(40, options.count, true);
    bytes.set(hexToBytes(options.lastHashHex), 48);
    return bytes;
}

function toBase64(bytes: Uint8Array): string {
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary);
}

/** Canned getAccountInfo response (base64 encoding), value null when absent. */
function accountInfoPayload(data: Uint8Array | null): Record<string, unknown> {
    return {
        jsonrpc: "2.0",
        id: 1,
        result: {
            context: { slot: 1 },
            value:
                data === null
                    ? null
                    : {
                          data: [toBase64(data), "base64"],
                          executable: false,
                          lamports: 1_000_000,
                          owner: "11111111111111111111111111111111",
                          rentEpoch: 0,
                          space: 80,
                      },
        },
    };
}

describe("fetchChainHead", () => {
    test("decodes an 80 byte account from a canned getAccountInfo response", async () => {
        const authority = new Uint8Array(32).fill(0x01);
        const lastHashHex = "ab".repeat(32);
        const data = buildChainHeadBytes({ authority, count: 2n, lastHashHex });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const view: ChainHeadView | null = await fetchChainHead(PDA);

        expect(view).not.toBeNull();
        if (view === null) {
            return;
        }
        expect(view.count).toBe(2n);
        expect(view.lastHashHex).toBe(lastHashHex);
        expect(view.pdaBase58).toBe(PDA);
        expect(view.authorityBase58).toBe(base58Encode(authority));
        expect(view.authorityBase58.length).toBeGreaterThanOrEqual(32);
        expect(view.authorityBase58.length).toBeLessThanOrEqual(44);
        expect(view.authorityBase58.length).toBeGreaterThan(0);

        expect(fetchLog).toHaveLength(1);
        const call = firstFetchCall();
        expect(call.url).toBe(RPC_URL);
        expect(call.method).toBe("POST");
        const body = parseFetchBody(call);
        expect(body.method).toBe("getAccountInfo");
        expect(JSON.stringify(body.params)).toContain(PDA);
        expect(JSON.stringify(body.params)).toContain('"encoding":"base64"');
    });

    test("throws when the account data is 79 bytes instead of 80", async () => {
        const data = new Uint8Array(79);
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const error: unknown = await fetchChainHead(PDA).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(Error);
        const message = error instanceof Error ? error.message : String(error);
        expect(message).toContain("79 bytes");
        expect(message).toContain("expected 80");
    });

    test("returns null when the account does not exist", async () => {
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(null))));

        const view = await fetchChainHead(PDA);

        expect(view).toBeNull();
        expect(fetchLog).toHaveLength(1);
    });

    test("encodes the authority with leading zero bytes preserved as 1 characters", async () => {
        const authority = new Uint8Array(32);
        const lastHashHex = "11".repeat(32);
        const data = buildChainHeadBytes({ authority, count: 1n, lastHashHex });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const view = await fetchChainHead(PDA);

        expect(view).not.toBeNull();
        if (view === null) {
            return;
        }
        expect(view.authorityBase58).toBe("1".repeat(32));
        expect(view.authorityBase58).toBe(base58Encode(authority));
    });
});

describe("verifyAnchorAgainstRecord", () => {
    test("passes all four checks when the chain head matches the recomputed record hash", async () => {
        const record = genesisRecord();
        const hash = await recordHash(record);
        const data = buildChainHeadBytes({
            authority: new Uint8Array(32).fill(0x01),
            count: 1n,
            lastHashHex: hash,
        });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(true);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        for (const check of result.checks) {
            expect(check.passed).toBe(true);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        expect(checkNamed(result, "anchor account exists").detail).toContain(
            `ChainHead account found at ${PDA}`,
        );
        expect(checkNamed(result, "count recorded").detail).toContain("count 1");
        expect(checkNamed(result, "chain head matches memo record").detail).toContain(
            hash.slice(0, 8),
        );
        expect(result.explorerUrl).not.toBeNull();
        expect(result.explorerUrl).toContain("/address/");
        expect(result.explorerUrl).toContain(PDA);
        expect(result.explorerUrl).toContain("cluster=devnet");
    });

    test("fails the chain head check when the account hash differs from the record hash", async () => {
        const record = genesisRecord();
        const recomputed = await recordHash(record);
        const data = buildChainHeadBytes({
            authority: new Uint8Array(32).fill(0x01),
            count: 3n,
            lastHashHex: "cd".repeat(32),
        });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(false);
        const match = checkNamed(result, "chain head matches memo record");
        expect(match.passed).toBe(false);
        expect(match.detail).toContain("expected ");
        expect(match.detail).toContain(recomputed.slice(0, 8));
        expect(match.detail).toContain("cdcdcdcd");
        expect(checkNamed(result, "anchor account exists").passed).toBe(true);
        expect(checkNamed(result, "count recorded").passed).toBe(true);
        expect(checkNamed(result, "authority is well formed").passed).toBe(true);
    });

    test("fails all four checks with skipped details when the account is absent", async () => {
        const record = genesisRecord();
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(null))));

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(false);
        expect(result.checks).toHaveLength(4);
        for (const check of result.checks) {
            expect(check.passed).toBe(false);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        expect(checkNamed(result, "anchor account exists").detail).toContain(
            `no ChainHead account at ${PDA}`,
        );
        expect(checkNamed(result, "count recorded").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "chain head matches memo record").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "authority is well formed").detail).toBe(SKIPPED_DETAIL);
        expect(result.explorerUrl).not.toBeNull();
    });

    test("reports failed checks instead of throwing when fetch rejects", async () => {
        const record = genesisRecord();
        stubFetch(() => Promise.reject(new TypeError("network unreachable")));

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        const exists = checkNamed(result, "anchor account exists");
        expect(exists.passed).toBe(false);
        expect(exists.detail).toContain("network unreachable");
        expect(checkNamed(result, "count recorded").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "chain head matches memo record").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "authority is well formed").detail).toBe(SKIPPED_DETAIL);
    });

    test("reports failed checks instead of throwing on an RPC error payload", async () => {
        const record = genesisRecord();
        stubFetch(() =>
            Promise.resolve(
                Response.json({
                    jsonrpc: "2.0",
                    id: 1,
                    error: { code: -32602, message: "Invalid params" },
                }),
            ),
        );

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        const exists = checkNamed(result, "anchor account exists");
        expect(exists.passed).toBe(false);
        expect(exists.detail).toContain("RPC error");
        expect(exists.detail).toContain("Invalid params");
        expect(checkNamed(result, "count recorded").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "chain head matches memo record").detail).toBe(SKIPPED_DETAIL);
        expect(checkNamed(result, "authority is well formed").detail).toBe(SKIPPED_DETAIL);
    });

    test("fails only the count recorded check when the chain head count is zero", async () => {
        const record = genesisRecord();
        const hash = await recordHash(record);
        const data = buildChainHeadBytes({
            authority: new Uint8Array(32).fill(0x01),
            count: 0n,
            lastHashHex: hash,
        });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const result = await verifyAnchorAgainstRecord(record, PDA);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        const count = checkNamed(result, "count recorded");
        expect(count.passed).toBe(false);
        expect(count.detail).toContain("count 0");
        expect(count.detail).toContain("no resolution has been recorded");
        expect(checkNamed(result, "anchor account exists").passed).toBe(true);
        expect(checkNamed(result, "chain head matches memo record").passed).toBe(true);
        expect(checkNamed(result, "authority is well formed").passed).toBe(true);
    });

    test("authority matches expected when the expected authority equals the account authority", async () => {
        const record = genesisRecord();
        const hash = await recordHash(record);
        const authorityBytes = new Uint8Array(32).fill(0x01);
        // Same encoding approach as the fetchChainHead happy path, which pins
        // view.authorityBase58 against base58Encode(authority).
        const expectedAuthority = base58Encode(authorityBytes);
        const data = buildChainHeadBytes({
            authority: authorityBytes,
            count: 1n,
            lastHashHex: hash,
        });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));

        const result = await verifyAnchorAgainstRecord(record, PDA, expectedAuthority);

        expect(result.ok).toBe(true);
        expect(result.checks.map((check) => check.name)).toEqual([
            "anchor account exists",
            "count recorded",
            "chain head matches memo record",
            "authority matches expected",
        ]);
        for (const check of result.checks) {
            expect(check.passed).toBe(true);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        const authority = checkNamed(result, "authority matches expected");
        expect(authority.detail).toContain(expectedAuthority);
        expect(authority.detail).toContain("matches the expected authority");
        expect(authority.detail).not.toContain("(shape check only)");
        expect(checkNamed(result, "anchor account exists").detail).toContain(
            `ChainHead account found at ${PDA}`,
        );
        expect(checkNamed(result, "count recorded").detail).toContain("count 1");
        expect(checkNamed(result, "chain head matches memo record").detail).toContain(
            hash.slice(0, 8),
        );
        expect(result.explorerUrl).not.toBeNull();
        expect(result.explorerUrl).toContain(PDA);
    });

    test("authority matches expected fails when the expected authority differs", async () => {
        const record = genesisRecord();
        const hash = await recordHash(record);
        const authorityBytes = new Uint8Array(32).fill(0x01);
        const accountAuthority = base58Encode(authorityBytes);
        const data = buildChainHeadBytes({
            authority: authorityBytes,
            count: 1n,
            lastHashHex: hash,
        });
        stubFetch(() => Promise.resolve(Response.json(accountInfoPayload(data))));
        const otherAuthority = "6hThQfouZUGyub41wZtLpwAZawPF7vwPDopMwvpyT5fT";

        const result = await verifyAnchorAgainstRecord(record, PDA, otherAuthority);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual([
            "anchor account exists",
            "count recorded",
            "chain head matches memo record",
            "authority matches expected",
        ]);
        const authority = checkNamed(result, "authority matches expected");
        expect(authority.passed).toBe(false);
        expect(authority.detail).toContain("does not match");
        expect(authority.detail).toContain(accountAuthority);
        expect(authority.detail).toContain(otherAuthority);
        expect(authority.detail).not.toContain("(shape check only)");
        // The other checks still behave as in the happy path.
        expect(checkNamed(result, "anchor account exists").passed).toBe(true);
        expect(checkNamed(result, "count recorded").passed).toBe(true);
        expect(checkNamed(result, "chain head matches memo record").passed).toBe(true);
        expect(checkNamed(result, "anchor account exists").detail).toContain(
            `ChainHead account found at ${PDA}`,
        );
        expect(checkNamed(result, "count recorded").detail).toContain("count 1");
        expect(checkNamed(result, "chain head matches memo record").detail).toContain(
            hash.slice(0, 8),
        );
        expect(result.explorerUrl).not.toBeNull();
        expect(result.explorerUrl).toContain(PDA);
    });
});

describe("base58 helper", () => {
    test("pins the local encoder to known vectors used for authority assertions", () => {
        expect(base58Encode(new Uint8Array([]))).toBe("");
        expect(base58Encode(new Uint8Array([0]))).toBe("1");
        expect(base58Encode(new Uint8Array([0, 0, 1]))).toBe("112");
        expect(base58Encode(new TextEncoder().encode("hello"))).toBe("Cn8eVZg");
        expect(base58Encode(new TextEncoder().encode("hello world"))).toBe(
            "StV1DL6CwTryKyV",
        );
        expect(bytesToHex(new Uint8Array([0xab, 0x01]))).toBe("ab01");
    });
});
