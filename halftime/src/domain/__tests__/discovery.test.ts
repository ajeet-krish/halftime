import { describe, expect, test } from "vitest";

import catalogJson from "../../../fixtures/discovery-catalog.json";
import type { Match, Position } from "../../data/source";
import { suggestMarkets } from "../discovery";
import type { CatalogMarket } from "../discovery";

const catalog = (catalogJson as { markets: CatalogMarket[] }).markets;

/** Warm entries of the real fixture catalog, already in ranking order. */
const WARM_IDS = [
    "sug-ars-chec-ovr",
    "sug-liv-bri-ht",
    "sug-mci-new-cls",
    "sug-ars-saka-gb",
    "sug-chel-liv-cls",
    "sug-mci-2026-golden",
];

/** Cold entries of the real fixture catalog (no holding connects to them). */
const COLD_IDS = ["sug-tot-avl-1", "sug-ucl-real-1"];

function makeMatch(id: string, teamA: string, teamB: string, kickoffTs: number): Match {
    return {
        id,
        competition: "Premier League",
        teamA,
        teamB,
        kickoffTs,
        status: "SCHEDULED",
        score: null,
    };
}

function makePosition(
    marketId: string,
    matchId: string | null,
    overrides: Partial<Position> = {},
): Position {
    return {
        marketId,
        matchId,
        eventPubkey: `EventPubkey${marketId}`,
        side: "YES",
        sizeCents: 2500n,
        entryPriceScaled: "6200",
        markPriceScaled: "6150",
        venue: "fixture",
        resolutionAuthority: "fixture-authority",
        criteriaText: "Match result: team A wins",
        disputeSignal: null,
        ...overrides,
    };
}

function makeFuturesPosition(marketId: string, tournamentId: string): Position {
    return makePosition(marketId, null, { marketType: "FUTURES", tournamentId });
}

/** The three real slate matches, with team names matching the catalog teams. */
const SLATE_MATCHES: Match[] = [
    makeMatch("match-ars-che", "Arsenal", "Chelsea", 1000),
    makeMatch("match-liv-bri", "Liverpool", "Brighton", 2000),
    makeMatch("match-mci-new", "Manchester City", "Newcastle", 3000),
];

/** One held position per real slate match: the minimal mirror of the real slate. */
function heldSlatePositions(): Position[] {
    return [
        makePosition("mkt-ars-che-1", "match-ars-che"),
        makePosition("mkt-liv-bri-1", "match-liv-bri"),
        makePosition("mkt-mci-new-1", "match-mci-new"),
    ];
}

describe("suggestMarkets against the real fixture catalog", () => {
    test("held slate returns exactly the 6 warm entries, 3 HOLDS_MATCH first, default limit 3", () => {
        const all = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog,
            limit: 8,
        });

        // 2 cold entries excluded, 6 warm remain
        expect(all).toHaveLength(6);
        expect(all.map((suggestion) => suggestion.market.marketId)).toEqual(WARM_IDS);

        // ranking priority: MATCH before TEAM, marketId ascending inside each tier
        expect(all.map((suggestion) => suggestion.rationaleCode)).toEqual([
            "HOLDS_MATCH",
            "HOLDS_MATCH",
            "HOLDS_MATCH",
            "HOLDS_TEAM",
            "HOLDS_TEAM",
            "HOLDS_TEAM",
        ]);

        // default limit 3 keeps only the first three, the HOLDS_MATCH tier in marketId order
        const top3 = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog,
        });
        expect(top3).toHaveLength(3);
        expect(top3.map((suggestion) => suggestion.market.marketId)).toEqual([
            "sug-ars-chec-ovr",
            "sug-liv-bri-ht",
            "sug-mci-new-cls",
        ]);
        expect(top3.every((suggestion) => suggestion.rationaleCode === "HOLDS_MATCH")).toBe(
            true,
        );
    });

    test("cold entries sug-tot-avl-1 and sug-ucl-real-1 never appear at any limit", () => {
        for (const limit of [0, 1, 3, 6, 8, 100]) {
            const ids = suggestMarkets({
                matches: SLATE_MATCHES,
                positions: heldSlatePositions(),
                catalog,
                limit,
            }).map((suggestion) => suggestion.market.marketId);
            for (const coldId of COLD_IDS) {
                expect(ids).not.toContain(coldId);
            }
        }
    });

    test("a catalog entry whose marketId equals a held position id is excluded", () => {
        const positions = [
            makePosition("mkt-held-1", "match-ars-che"),
            makePosition("mkt-liv-bri-1", "match-liv-bri"),
        ];
        // marketId equals a held position id, yet everything else makes it warm
        // (its match is held), so only the held exclusion can drop it
        const overlap: CatalogMarket = {
            marketId: "mkt-held-1",
            question: "Will Arsenal win the match?",
            marketType: "MATCH_RESULT",
            matchId: "match-ars-che",
            tournamentId: null,
            teams: ["Arsenal"],
            entryPriceScaled: "5000",
        };
        const warmControl: CatalogMarket = {
            marketId: "sug-warm-1",
            question: "Will Chelsea win the match?",
            marketType: "MATCH_RESULT",
            matchId: "match-ars-che",
            tournamentId: null,
            teams: ["Chelsea"],
            entryPriceScaled: "4500",
        };

        const result = suggestMarkets({
            matches: SLATE_MATCHES,
            positions,
            catalog: [overlap, warmControl],
            limit: 8,
        });

        expect(result.map((suggestion) => suggestion.market.marketId)).toEqual([
            "sug-warm-1",
        ]);
    });

    test("rationale text discloses the holding and carries no advice words", () => {
        const suggestions = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog,
            limit: 8,
        });

        // both warm codes are represented so both text rules are exercised
        expect(new Set(suggestions.map((suggestion) => suggestion.rationaleCode))).toEqual(
            new Set(["HOLDS_MATCH", "HOLDS_TEAM"]),
        );

        for (const suggestion of suggestions) {
            if (suggestion.rationaleCode === "HOLDS_MATCH") {
                expect(suggestion.rationale).toContain("Because you hold positions on");
            }
            if (suggestion.rationaleCode === "HOLDS_TEAM") {
                expect(suggestion.rationale).toContain(
                    "Because you hold positions on a match involving",
                );
            }
            expect(suggestion.rationale).not.toMatch(/you should|recommended|best pick/i);
        }
    });

    test("held futures position routes a same tournament entry to HOLDS_TOURNAMENT first", () => {
        const positions = [...heldSlatePositions(), makeFuturesPosition("mkt-ucl-1", "ucl-2027")];
        const suggestions = suggestMarkets({
            matches: SLATE_MATCHES,
            positions,
            catalog,
            limit: 8,
        });

        // sug-ucl-real-1 turns warm: 6 warm entries plus the futures one
        expect(suggestions).toHaveLength(7);
        const futuresSuggestion = suggestions.find(
            (suggestion) => suggestion.market.marketId === "sug-ucl-real-1",
        );
        expect(futuresSuggestion).toBeDefined();
        expect(futuresSuggestion?.rationaleCode).toBe("HOLDS_TOURNAMENT");
        expect(futuresSuggestion?.rationale).toBe("Because you hold Champions League futures");

        // HOLDS_TOURNAMENT has the lowest rank, so it sits after MATCH and TEAM
        expect(suggestions.at(-1)?.market.marketId).toBe("sug-ucl-real-1");

        // first assignment order: tournament beats match when both apply
        const bothApply: CatalogMarket = {
            marketId: "sug-prec-1",
            question: "Tournament and match both held?",
            marketType: "MATCH_RESULT",
            matchId: "match-ars-che",
            tournamentId: "ucl-2027",
            teams: ["Arsenal"],
            entryPriceScaled: "3000",
        };
        const precedence = suggestMarkets({
            matches: SLATE_MATCHES,
            positions,
            catalog: [bothApply],
            limit: 8,
        });
        expect(precedence).toHaveLength(1);
        expect(precedence[0]?.rationaleCode).toBe("HOLDS_TOURNAMENT");
    });

    test("two calls on identical input produce identical arrays", () => {
        const first = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog,
            limit: 8,
        });
        const second = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog,
            limit: 8,
        });
        expect(first).toEqual(second);

        // ranking is a total order on unique marketIds, so input order cannot leak through
        const reversed = suggestMarkets({
            matches: SLATE_MATCHES,
            positions: heldSlatePositions(),
            catalog: [...catalog].reverse(),
            limit: 8,
        });
        expect(reversed).toEqual(first);
    });

    test("limit 0 returns an empty array", () => {
        expect(
            suggestMarkets({
                matches: SLATE_MATCHES,
                positions: heldSlatePositions(),
                catalog,
                limit: 0,
            }),
        ).toEqual([]);

        // a negative limit is clamped to zero instead of wrapping slice
        expect(
            suggestMarkets({
                matches: SLATE_MATCHES,
                positions: heldSlatePositions(),
                catalog,
                limit: -5,
            }),
        ).toEqual([]);
    });

    test("fixture catalog entries include venue deep links", () => {
        for (const entry of catalog) {
            expect(entry.venue).toBeTruthy();
            expect(entry.url).toMatch(/^https:\/\//);
        }
    });
});
