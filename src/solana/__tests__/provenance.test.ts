import { describe, expect, test } from "vitest";

import type { ProvenanceRecord } from "../../data/source";
import { explorerTxUrl } from "../config";
import {
    GENESIS_HASH,
    MEMO_PREFIX,
    PROVENANCE_SCHEMA_VERSION,
    canonicalJson,
    chainLink,
    encodeMemo,
    parseMemo,
    recordHash,
} from "../provenance";

const ZEROS_64 =
    "0000000000000000000000000000000000000000000000000000000000000000";

function baseRecord(): ProvenanceRecord {
    return {
        marketId: "m1",
        outcome: "YES",
        source: "s",
        timestamp: 100,
        priorHash: ZEROS_64,
    };
}

function memoFromPayload(payload: Record<string, unknown>): string {
    return MEMO_PREFIX + JSON.stringify(payload);
}

function validPayload(): Record<string, unknown> {
    return {
        schemaVersion: PROVENANCE_SCHEMA_VERSION,
        marketId: "m1",
        outcome: "YES",
        source: "s",
        timestamp: 100,
        priorHash: ZEROS_64,
        recordHash: ZEROS_64,
    };
}

function expectMemoFailure(memo: string): void {
    const parsed = parseMemo(memo);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
        throw new Error("expected parseMemo to return ok false but it succeeded");
    }
    expect(parsed.error.length).toBeGreaterThan(0);
}

describe("canonicalJson", () => {
    test("produces the pinned sorted key string for a fixed record", async () => {
        const r = baseRecord();
        const pinned =
            '{"marketId":"m1","outcome":"YES","priorHash":"0000000000000000000000000000000000000000000000000000000000000000","source":"s","timestamp":100}';
        expect(canonicalJson(r)).toBe(pinned);
    });
});

describe("recordHash", () => {
    test("returns 64 lowercase hex characters", async () => {
        const hash = await recordHash(baseRecord());
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(hash.length).toBe(64);
    });

    test("is deterministic for the same record", async () => {
        const r = baseRecord();
        const first = await recordHash(r);
        const second = await recordHash(r);
        expect(second).toBe(first);
    });

    test("changes when the timestamp changes", async () => {
        const r = baseRecord();
        const changed = await recordHash({ ...r, timestamp: 101 });
        expect(changed).not.toBe(await recordHash(r));
    });

    test("differs between a genesis priorHash and a different priorHash", async () => {
        const r = baseRecord();
        const withGenesis = await recordHash({ ...r, priorHash: GENESIS_HASH });
        const withOther = await recordHash({ ...r, priorHash: "f".repeat(64) });
        expect(withGenesis).not.toBe(withOther);
    });
});

describe("encodeMemo and parseMemo round trip", () => {
    test("encodeMemo starts with the halftime memo prefix", async () => {
        const memo = await encodeMemo(baseRecord());
        expect(memo.startsWith(MEMO_PREFIX)).toBe(true);
        expect(MEMO_PREFIX).toBe("halftime:v1:");
    });

    test("parseMemo of encodeMemo returns the same fields and recordHash", async () => {
        const r = baseRecord();
        const memo = await encodeMemo(r);
        const parsed = parseMemo(memo);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) {
            throw new Error(`expected parseMemo success, got: ${parsed.error}`);
        }
        expect(parsed.record.marketId).toBe(r.marketId);
        expect(parsed.record.outcome).toBe(r.outcome);
        expect(parsed.record.source).toBe(r.source);
        expect(parsed.record.timestamp).toBe(r.timestamp);
        expect(parsed.record.priorHash).toBe(r.priorHash);
        expect(parsed.recordHash).toBe(await recordHash(r));
    });
});

describe("parseMemo failure cases", () => {
    test("rejects a memo without the prefix", async () => {
        expectMemoFailure(JSON.stringify(validPayload()));
    });

    test("rejects garbage JSON after the prefix", async () => {
        expectMemoFailure(MEMO_PREFIX + "{not valid json");
    });

    test("rejects schemaVersion 2", async () => {
        expectMemoFailure(memoFromPayload({ ...validPayload(), schemaVersion: 2 }));
    });

    test("rejects a priorHash that is not 64 hex characters", async () => {
        expectMemoFailure(memoFromPayload({ ...validPayload(), priorHash: "xyz" }));
    });

    test("rejects a timestamp given as a string", async () => {
        expectMemoFailure(memoFromPayload({ ...validPayload(), timestamp: "100" }));
    });

    test("rejects an empty string", async () => {
        expectMemoFailure("");
    });
});

describe("chainLink", () => {
    test("returns true when prevHash matches the record priorHash", async () => {
        const r = { ...baseRecord(), priorHash: "a".repeat(64) };
        expect(await chainLink("a".repeat(64), r)).toBe(true);
    });

    test("returns false when prevHash does not match", async () => {
        const r = { ...baseRecord(), priorHash: "a".repeat(64) };
        expect(await chainLink("b".repeat(64), r)).toBe(false);
    });

    test("returns true for a record with the genesis priorHash", async () => {
        const r = { ...baseRecord(), priorHash: GENESIS_HASH };
        expect(await chainLink(GENESIS_HASH, r)).toBe(true);
    });
});

describe("explorerTxUrl", () => {
    test("builds the devnet explorer link for a signature", async () => {
        expect(explorerTxUrl("abc")).toBe(
            "https://explorer.solana.com/tx/abc?cluster=devnet",
        );
    });
});

describe("module constants", () => {
    test("GENESIS_HASH is exactly 64 zero characters", async () => {
        expect(GENESIS_HASH).toBe("0".repeat(64));
        expect(GENESIS_HASH.length).toBe(64);
        expect(GENESIS_HASH).toMatch(/^0{64}$/);
    });

    test("MEMO_PREFIX is halftime:v1:", async () => {
        expect(MEMO_PREFIX).toBe("halftime:v1:");
    });
});
