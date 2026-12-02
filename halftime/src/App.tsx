import { useEffect, useMemo, useState } from "react";

import proofJson from "../fixtures/provenance-proof.json";
import catalogJson from "../fixtures/discovery-catalog.json";
import { FixtureClient, loadDefaultFixture } from "./data/fixtureClient";
import { loadDefaultFixtureStats } from "./data/fixtureStatsClient";
import type { Match, Position, ProvenanceRecord } from "./data/source";
import type { MatchStats } from "./data/statsSource";
import { groupPositions } from "./domain/grouping";
import type { GroupingResult } from "./domain/grouping";
import { pnl_cents, parse_scaled } from "./domain/money";
import { computeSlateExposure } from "./domain/exposure";
import type { SlateExposure } from "./domain/exposure";
import {
    REPLAY_TICK_COUNT,
    replayStateAt,
    applyReplay,
    type ReplayState,
} from "./domain/replay";
import type { CatalogMarket } from "./domain/discovery";
import { SolanaWalletProvider } from "./solana/wallet";
import { Topbar } from "./ui/Topbar";
import MatchRail from "./ui/MatchRail";
import FuturesRail from "./ui/FuturesRail";
import PositionDrawer from "./ui/PositionDrawer";
import DisclosureFooter from "./ui/DisclosureFooter";
import { ManualEntryForm } from "./ui/ManualEntryForm";
import { DiscoveryStrip } from "./ui/DiscoveryStrip";

interface SlateData {
    matches: Match[];
    positions: Position[];
    provenance: ProvenanceRecord[];
}

interface ProvenanceProof {
    signature: string;
    memo: string;
    record: {
        marketId: string;
        outcome: string;
        source: string;
        timestamp: number;
        priorHash: string;
    };
    cluster: string;
    writtenAt: number;
}

const proof = proofJson as ProvenanceProof;

const catalogMarkets = (catalogJson as { markets: CatalogMarket[] }).markets;

function positionPnl(position: Position): bigint {
    return pnl_cents(
        parse_scaled(position.entryPriceScaled),
        parse_scaled(position.markPriceScaled),
        position.sizeCents,
    );
}

export default function App() {
    const [source, setSource] = useState<FixtureClient | null>(null);
    const [data, setData] = useState<SlateData | null>(null);
    const [selected, setSelected] = useState<Position | null>(null);
    const [manualPositions, setManualPositions] = useState<Position[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [statsByMatch, setStatsByMatch] = useState<
        Record<string, MatchStats | null>
    >({});
    const [replayTick, setReplayTick] = useState(0);
    // ?static=1 freezes the fixture replay (used by deterministic site tests)
    const [replayEnabled] = useState(
        () => !new URLSearchParams(window.location.search).has("static"),
    );

    useEffect(() => {
        if (!replayEnabled || replayTick >= REPLAY_TICK_COUNT) {
            return;
        }
        const id = setInterval(() => {
            setReplayTick((t) => Math.min(t + 1, REPLAY_TICK_COUNT));
        }, 1500);
        return () => clearInterval(id);
    }, [replayTick, replayEnabled]);

    useEffect(() => {
        let cancelled = false;

        async function boot(): Promise<void> {
            try {
                const client = await loadDefaultFixture();
                if (cancelled) {
                    return;
                }
                setSource(client);

                const [matches, positions, provenance] = await Promise.all([
                    client.getMatches(),
                    client.getPositions(),
                    client.getProvenance(),
                ]);
                if (cancelled) {
                    return;
                }
                setData({ matches, positions, provenance });

                try {
                    const statsClient = await loadDefaultFixtureStats();
                    const entries = await Promise.all(
                        matches.map(
                            async (m) =>
                                [m.id, await statsClient.getMatchStats(m.id)] as const,
                        ),
                    );
                    if (!cancelled) {
                        setStatsByMatch(Object.fromEntries(entries));
                    }
                } catch {
                    if (!cancelled) {
                        setStatsByMatch({});
                    }
                }
            } catch (error) {
                if (cancelled) {
                    return;
                }
                setLoadError(
                    error instanceof Error ? error.message : String(error),
                );
            }
        }

        void boot();

        return () => {
            cancelled = true;
        };
    }, []);

    const replay = useMemo<ReplayState>(
        () => replayStateAt(replayTick),
        [replayTick],
    );

    const effectiveMatches = useMemo<Match[]>(
        () => (data === null ? [] : applyReplay(data.matches, replay)),
        [data, replay],
    );

    const effectivePositions = useMemo<Position[]>(() => {
        if (data === null) {
            return [];
        }
        return applyReplay([...data.positions, ...manualPositions], replay);
    }, [data, manualPositions, replay]);

    const result = useMemo<GroupingResult>(() => {
        if (data === null) {
            return { groups: [], tournamentGroups: [], unmatched: [] };
        }
        return groupPositions(effectiveMatches, effectivePositions);
    }, [data, effectiveMatches, effectivePositions]);

    const totalPnl = useMemo<bigint>(() => {
        if (data === null) {
            return 0n;
        }
        let total = 0n;
        for (const group of result.groups) {
            for (const position of group.positions) {
                total += positionPnl(position);
            }
        }
        for (const position of result.unmatched) {
            total += positionPnl(position);
        }
        for (const tournament of result.tournamentGroups) {
            for (const position of tournament.positions) {
                total += positionPnl(position);
            }
        }
        return total;
    }, [data, result]);

    const selectedRecord = useMemo<ProvenanceRecord | null>(() => {
        if (selected === null) {
            return null;
        }
        if (proof.record.marketId === selected.marketId) {
            return proof.record as ProvenanceRecord;
        }
        if (data === null) {
            return null;
        }
        return (
            data.provenance.find((r) => r.marketId === selected.marketId) ??
            null
        );
    }, [data, selected]);

    const exposure: SlateExposure | null = useMemo(
        () => (data === null ? null : computeSlateExposure(result)),
        [data, result],
    );

    if (loadError !== null) {
        return (
            <SolanaWalletProvider>
                <div className="app-shell">
                    <div className="empty-state">
                        Could not load the fixture slate: {loadError}
                    </div>
                </div>
            </SolanaWalletProvider>
        );
    }

    if (source === null || data === null) {
        return (
            <SolanaWalletProvider>
                <div className="app-shell">
                    <div>Loading fixture slate...</div>
                </div>
            </SolanaWalletProvider>
        );
    }

    const selectedMatch =
        selected === null
            ? null
            : (effectiveMatches.find((match) => match.id === selected.matchId) ??
              null);

    // from fixtures/provenance-proof.json, written by the driver script;
    // the signature only applies when the selected position is the proof's market
    const provenanceSignature: string | null =
        selected !== null && selected.marketId === proof.record.marketId
            ? proof.signature
            : null;

    return (
        <SolanaWalletProvider>
            <div className="app-shell">
                <Topbar
                    mode={source.mode}
                    fixtureLabel={source.getLabel()}
                    totalPnlCents={totalPnl}
                />
                <MatchRail
                    result={result}
                    onSelectPosition={setSelected}
                    statsByMatch={statsByMatch}
                    exposure={exposure ?? undefined}
                />
                <FuturesRail
                    result={result}
                    exposure={exposure ?? undefined}
                    onSelectPosition={setSelected}
                />
                <ManualEntryForm
                    matches={data.matches}
                    onAdd={(position) =>
                        setManualPositions((prev) => [...prev, position])
                    }
                />
                <DiscoveryStrip
                    matches={effectiveMatches}
                    positions={effectivePositions}
                    catalog={catalogMarkets}
                />
                <DisclosureFooter
                    fixtureLabel={source.getLabel()}
                    isFixture={source.mode === "fixture"}
                />
                {selected !== null && (
                    <PositionDrawer
                        position={selected}
                        match={selectedMatch}
                        onClose={() => setSelected(null)}
                        provenanceRecord={selectedRecord}
                        provenanceSignature={provenanceSignature}
                    />
                )}
            </div>
        </SolanaWalletProvider>
    );
}
