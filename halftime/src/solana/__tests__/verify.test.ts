/**
 * Tests for verify.ts (code review F3, previously zero coverage).
 *
 * Covers the local memo checks (parse, binding to the displayed record,
 * record hash, chain link) and the onchain path against canned RPC responses.
 * The canned responses pin the requested encoding to the parsed shape, so the
 * class of bug where "json" was requested but a jsonParsed shape was parsed
 * cannot slip through again.
 */
import { afterEach, describe, expect, test, vi } from "vitest";

import proof from "../../../fixtures/provenance-proof.json";
import type { ProvenanceRecord } from "../../data/source";
import { MEMO_PROGRAM_ID, RPC_URL } from "../config";
import { GENESIS_HASH, MEMO_PREFIX, encodeMemo } from "../provenance";
import type { VerifyCheck, VerifyResult } from "../verify";
import { verifyLocal, verifyOnchain } from "../verify";

const EXPECTED_CHECK_ORDER = [
    "transaction found",
    "memo program",
    "memo parses",
    "memo matches record",
    "record hash matches",
    "chain link",
];

const LOCAL_CHECK_ORDER = [
    "memo parses",
    "memo matches record",
    "record hash matches",
    "chain link",
];

/** Returns the named check or fails with the actual check list. */
function checkNamed(result: VerifyResult, name: string): VerifyCheck {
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

/** Local base58 encoder for building the json encoded fallback fixture. */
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

/** Canned jsonParsed getTransaction response carrying the memo inline. */
function parsedTransactionPayload(memo: string, signature: string): Record<string, unknown> {
    return {
        jsonrpc: "2.0",
        id: 1,
        result: {
            slot: 1,
            blockTime: 1796154265,
            version: 0,
            transaction: {
                message: {
                    accountKeys: [
                        {
                            pubkey: "5Zf1J7x9Q2mKvR8pLcT4sWnYbH3dFgUaE6iZoXrMkPq",
                            signer: true,
                            writable: true,
                        },
                    ],
                    instructions: [{ programId: MEMO_PROGRAM_ID, parsed: memo }],
                    recentBlockhash: "abc",
                },
                signatures: [signature],
            },
            meta: {
                err: null,
                fee: 5000,
                preBalances: [],
                postBalances: [],
                logMessages: [],
                innerInstructions: [],
                loadedAddresses: { readonly: [], writable: [] },
            },
        },
    };
}

/**
 * Canned json encoded response: accountKeys are plain strings with the memo
 * program at index 3, and the instruction references it by programIdIndex
 * with the memo carried as base58 data.
 */
function jsonEncodedTransactionPayload(memo: string, signature: string): Record<string, unknown> {
    const memoData = base58Encode(new TextEncoder().encode(memo));
    return {
        jsonrpc: "2.0",
        id: 1,
        result: {
            slot: 1,
            blockTime: 1796154265,
            version: 0,
            transaction: {
                message: {
                    accountKeys: [
                        "11111111111111111111111111111111",
                        "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                        "5Zf1J7x9Q2mKvR8pLcT4sWnYbH3dFgUaE6iZoXrMkPq",
                        MEMO_PROGRAM_ID,
                    ],
                    instructions: [{ programIdIndex: 3, accounts: [0], data: memoData }],
                    recentBlockhash: "abc",
                },
                signatures: [signature],
            },
            meta: {
                err: null,
                fee: 5000,
                preBalances: [],
                postBalances: [],
                logMessages: [],
                innerInstructions: [],
                loadedAddresses: { readonly: [], writable: [] },
            },
        },
    };
}

describe("verifyLocal", () => {
    test("passes every check for a genesis memo verified against its own record", async () => {
        const record = genesisRecord();
        const memo = await encodeMemo(record);
        const result = await verifyLocal(memo, record, null);

        expect(result.ok).toBe(true);
        expect(result.explorerUrl).toBeNull();
        expect(result.checks.map((check) => check.name)).toEqual(LOCAL_CHECK_ORDER);
        for (const check of result.checks) {
            expect(check.passed).toBe(true);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        expect(checkNamed(result, "memo parses").detail).toContain(record.marketId);
        expect(checkNamed(result, "chain link").detail).toContain("genesis");
    });

    test("rejects a memo verified against a record with a different marketId", async () => {
        const record = genesisRecord();
        const memo = await encodeMemo(record);
        const expected: ProvenanceRecord = { ...record, marketId: "mkt-other-market" };
        const result = await verifyLocal(memo, expected, null);

        expect(result.ok).toBe(false);
        const match = checkNamed(result, "memo matches record");
        expect(match.passed).toBe(false);
        expect(match.detail).toContain("marketId");
        expect(match.detail).toContain("mkt-other-market");
        expect(match.detail).toContain(record.marketId);
        expect(checkNamed(result, "memo parses").passed).toBe(true);
        expect(checkNamed(result, "record hash matches").passed).toBe(true);
        expect(checkNamed(result, "chain link").passed).toBe(true);
    });

    interface FieldMismatchCase {
        label: string;
        field: "outcome" | "timestamp" | "source";
        expected: ProvenanceRecord;
    }

    const base = genesisRecord();
    const fieldMismatchCases: FieldMismatchCase[] = [
        {
            label: "a different outcome",
            field: "outcome",
            expected: { ...base, outcome: "NO" },
        },
        {
            label: "a different timestamp",
            field: "timestamp",
            expected: { ...base, timestamp: base.timestamp + 60_000 },
        },
        {
            label: "a different source",
            field: "source",
            expected: { ...base, source: "other-feed" },
        },
    ];

    test.each(fieldMismatchCases)(
        "rejects $label in the expected record",
        async ({ field, expected }) => {
            const memo = await encodeMemo(genesisRecord());
            const result = await verifyLocal(memo, expected, null);

            expect(result.ok).toBe(false);
            const match = checkNamed(result, "memo matches record");
            expect(match.passed).toBe(false);
            expect(match.detail).toContain("field mismatch");
            expect(match.detail).toContain(field);
            expect(match.detail).toContain(String(expected[field]));
            expect(checkNamed(result, "memo parses").passed).toBe(true);
            expect(checkNamed(result, "record hash matches").passed).toBe(true);
            expect(checkNamed(result, "chain link").passed).toBe(true);
        },
    );

    test("fails the chain link when a non genesis record is checked with a null prevHash", async () => {
        const record: ProvenanceRecord = { ...genesisRecord(), priorHash: "f".repeat(64) };
        const memo = await encodeMemo(record);
        const result = await verifyLocal(memo, record, null);

        expect(result.ok).toBe(false);
        const chain = checkNamed(result, "chain link");
        expect(chain.passed).toBe(false);
        expect(chain.detail).toContain("expected genesis");
        expect(chain.detail).toContain("ffffffff");
        expect(checkNamed(result, "memo parses").passed).toBe(true);
        expect(checkNamed(result, "memo matches record").passed).toBe(true);
        expect(checkNamed(result, "record hash matches").passed).toBe(true);
    });

    test("fails the chain link when prevHash does not match the record priorHash", async () => {
        const record: ProvenanceRecord = { ...genesisRecord(), priorHash: "a".repeat(64) };
        const memo = await encodeMemo(record);
        const result = await verifyLocal(memo, record, "b".repeat(64));

        expect(result.ok).toBe(false);
        const chain = checkNamed(result, "chain link");
        expect(chain.passed).toBe(false);
        expect(chain.detail).toContain("a".repeat(64));
        expect(chain.detail).toContain("b".repeat(64));
        expect(checkNamed(result, "memo matches record").passed).toBe(true);
    });

    test("passes the chain link when prevHash matches the record priorHash", async () => {
        const record: ProvenanceRecord = { ...genesisRecord(), priorHash: "a".repeat(64) };
        const memo = await encodeMemo(record);
        const result = await verifyLocal(memo, record, "a".repeat(64));

        expect(result.ok).toBe(true);
        const chain = checkNamed(result, "chain link");
        expect(chain.passed).toBe(true);
        expect(chain.detail).toContain("previous record");
    });

    const garbageMemos: { label: string; memo: string }[] = [
        {
            label: "plain garbage with no provenance prefix",
            memo: "not a provenance memo at all",
        },
        {
            label: "provenance prefix followed by invalid JSON",
            memo: MEMO_PREFIX + "{oops",
        },
    ];

    test.each(garbageMemos)("fails memo parses for $label", async ({ memo }) => {
        const result = await verifyLocal(memo, genesisRecord(), null);

        expect(result.ok).toBe(false);
        expect(result.checks).toHaveLength(4);
        for (const check of result.checks) {
            expect(check.passed).toBe(false);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        expect(result.explorerUrl).toBeNull();
    });
});

describe("verifyOnchain", () => {
    test("verifies the real devnet proof from a canned jsonParsed transaction", async () => {
        const signature = proof.signature;
        stubFetch(() =>
            Promise.resolve(Response.json(parsedTransactionPayload(proof.memo, signature))),
        );

        const result = await verifyOnchain(signature, proof.record, null);

        expect(result.ok).toBe(true);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        for (const check of result.checks) {
            expect(check.passed).toBe(true);
            expect(check.detail.length).toBeGreaterThan(0);
        }
        expect(result.explorerUrl).not.toBeNull();
        expect(result.explorerUrl).toContain(signature);
        expect(result.explorerUrl).toContain("cluster=devnet");

        expect(fetchLog).toHaveLength(1);
        const call = firstFetchCall();
        expect(call.url).toBe(RPC_URL);
        expect(call.method).toBe("POST");
        const body = parseFetchBody(call);
        expect(body.method).toBe("getTransaction");
        expect(JSON.stringify(body.params)).toContain('"encoding":"jsonParsed"');
        expect(JSON.stringify(body.params)).toContain(signature);
    });

    test("reports a missing transaction when the RPC result is null", async () => {
        stubFetch(() =>
            Promise.resolve(Response.json({ jsonrpc: "2.0", id: 1, result: null })),
        );

        const result = await verifyOnchain(proof.signature, proof.record, null);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual(["transaction found"]);
        const found = checkNamed(result, "transaction found");
        expect(found.passed).toBe(false);
        expect(found.detail).toContain("not found");
        expect(result.explorerUrl).toContain(proof.signature);
    });

    test("fails the rpc reachable check when fetch rejects", async () => {
        stubFetch(() => Promise.reject(new TypeError("network unreachable")));

        const result = await verifyOnchain(proof.signature, proof.record, null);

        expect(result.ok).toBe(false);
        expect(result.checks.map((check) => check.name)).toEqual(["rpc reachable"]);
        const rpc = checkNamed(result, "rpc reachable");
        expect(rpc.passed).toBe(false);
        expect(rpc.detail).toContain("network unreachable");
    });

    test("fails the rpc reachable check when the RPC returns an error object", async () => {
        stubFetch(() =>
            Promise.resolve(
                Response.json({
                    jsonrpc: "2.0",
                    id: 1,
                    error: { code: -32005, message: "Block not available" },
                }),
            ),
        );

        const result = await verifyOnchain(proof.signature, proof.record, null);

        expect(result.ok).toBe(false);
        const rpc = checkNamed(result, "rpc reachable");
        expect(rpc.passed).toBe(false);
        expect(rpc.detail).toContain("RPC error");
        expect(rpc.detail).toContain("Block not available");
    });

    test("decodes a json encoded memo instruction by programIdIndex and base58 data", async () => {
        const signature = proof.signature;
        stubFetch(() =>
            Promise.resolve(
                Response.json(jsonEncodedTransactionPayload(proof.memo, signature)),
            ),
        );

        const result = await verifyOnchain(signature, proof.record, null);

        expect(result.ok).toBe(true);
        expect(result.checks.map((check) => check.name)).toEqual(EXPECTED_CHECK_ORDER);
        for (const check of result.checks) {
            expect(check.passed).toBe(true);
        }
        expect(checkNamed(result, "memo program").passed).toBe(true);
        expect(checkNamed(result, "memo parses").passed).toBe(true);
        expect(result.explorerUrl).toContain(signature);
    });
});

describe("base58 helper", () => {
    test("encodes the known vectors used to build the json fallback fixture", () => {
        expect(base58Encode(new Uint8Array([]))).toBe("");
        expect(base58Encode(new Uint8Array([0]))).toBe("1");
        expect(base58Encode(new Uint8Array([0, 0, 1]))).toBe("112");
        expect(base58Encode(new TextEncoder().encode("hello"))).toBe("Cn8eVZg");
        expect(base58Encode(new TextEncoder().encode("hello world"))).toBe(
            "StV1DL6CwTryKyV",
        );
    });
});
