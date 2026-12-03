import { describe, expect, test, vi } from "vitest";
import { FixtureClient } from "../fixtureClient";
import {
    loadLiveSlateWithFallback,
    mapJupiterEventToMatch,
    mapJupiterPosition,
    microUsdToCents,
    microUsdToScaled,
} from "../liveClient";

const sampleFixture = new FixtureClient({
    schema_version: 1,
    label: "fixture data: test slate",
    captured_at_ts: 1764720000000,
    matches: [
        {
            id: "match-ars-che",
            competition: "Premier League",
            teamA: "Arsenal",
            teamB: "Chelsea",
            kickoffTs: 1764720000000,
            status: "LIVE",
            score: {
                a: 1,
                b: 0,
                clockLabel: "62'",
                sourceLabel: "fixture",
                lastUpdatedTs: 1764720000000,
            },
        },
    ],
    positions: [
        {
            marketId: "mkt-ars-che-1",
            matchId: "match-ars-che",
            eventPubkey: "EventPubkey111111111111111111111111111111111",
            side: "YES",
            sizeCents: "2500",
            entryPriceScaled: "5500",
            markPriceScaled: "6200",
            venue: "fixture",
            resolutionAuthority: "fixture-authority",
            criteriaText: "Arsenal wins",
            disputeSignal: null,
        },
    ],
    provenance: [],
});

describe("micro-USD integer conversions", () => {
    test("converts micro-USD to scaled 10000=1.00 and cents using bigint", () => {
        expect(microUsdToScaled("620000")).toBe("6200");
        expect(microUsdToScaled(450000)).toBe("4500");
        expect(microUsdToCents("25000000")).toBe(2500n);
        expect(microUsdToCents("1234567")).toBe(123n);
    });
});

describe("Jupiter mappers", () => {
    test("maps Jupiter event to Match", () => {
        const match = mapJupiterEventToMatch({
            eventId: "evt-1",
            title: "Arsenal vs Chelsea",
            subtitle: "Premier League",
            status: "LIVE",
            beginAt: 1764720,
            liveScore: { homeScore: 2, awayScore: 1, clock: "74'" },
        });
        expect(match.id).toBe("evt-1");
        expect(match.teamA).toBe("Arsenal");
        expect(match.teamB).toBe("Chelsea");
        expect(match.status).toBe("LIVE");
        expect(match.score?.a).toBe(2);
        expect(match.score?.b).toBe(1);
    });

    test("maps Jupiter position to Position with bigint sizeCents", () => {
        const pos = mapJupiterPosition({
            pubkey: "PosPubkey111",
            marketId: "mkt-1",
            eventId: "evt-1",
            isYes: false,
            sizeUsd: "15000000",
            avgPrice: "400000",
            markPrice: "520000",
            provider: "polymarket",
            marketQuestion: "Will Arsenal win?",
        });
        expect(pos.side).toBe("NO");
        expect(pos.sizeCents).toBe(1500n);
        expect(pos.entryPriceScaled).toBe("4000");
        expect(pos.markPriceScaled).toBe("5200");
        expect(pos.venue).toBe("polymarket");
    });
});

describe("loadLiveSlateWithFallback", () => {
    test("falls back to fixture mode when Jupiter returns 403 geo-block", async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            status: 403,
        });
        vi.stubGlobal("fetch", fetchMock);
        try {
            const res = await loadLiveSlateWithFallback("WalletPubkey111", sampleFixture);
            expect(res.mode).toBe("fixture");
            expect(res.matches).toHaveLength(1);
            expect(res.positions).toHaveLength(1);
            expect(res.fallbackReason).toContain("403");
        } finally {
            vi.unstubAllGlobals();
        }
    });

    test("returns live mode when Jupiter returns events and positions", async () => {
        const fetchMock = vi.fn().mockImplementation((url: string) => {
            if (url.includes("path=%2Fevents")) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        data: [{ eventId: "evt-live", title: "Liverpool vs Brighton" }],
                    }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: async () => ({
                    data: [
                        {
                            marketId: "mkt-live",
                            eventId: "evt-live",
                            isYes: true,
                            sizeUsd: "50000000",
                            avgPrice: "500000",
                            markPrice: "600000",
                            provider: "polymarket",
                        },
                    ],
                }),
            });
        });
        vi.stubGlobal("fetch", fetchMock);
        try {
            const res = await loadLiveSlateWithFallback("WalletPubkey111", sampleFixture);
            expect(res.mode).toBe("live");
            expect(res.matches[0]?.id).toBe("evt-live");
            expect(res.positions[0]?.sizeCents).toBe(5000n);
            expect(res.fallbackReason).toBeNull();
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
