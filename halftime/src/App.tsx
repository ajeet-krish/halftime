import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import proofJson from "../fixtures/provenance-proof.json";
import catalogJson from "../fixtures/discovery-catalog.json";
import { FixtureClient, loadDefaultFixture } from "./data/fixtureClient";
import { loadLiveSlateWithFallback } from "./data/liveClient";
import {
    FixtureStatsClient,
    loadDefaultFixtureStats,
} from "./data/fixtureStatsClient";
import { fetchLiveStatsForMatches } from "./data/espnStatsClient";
import { loadDiscoveryCatalogWithFallback } from "./data/polymarketDiscovery";
import { useLivePolling } from "./data/useLivePolling";
import type { Match, Position, ProvenanceRecord, SourceMode } from "./data/source";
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
import { SolanaWalletProvider, usePasteAddress, useWalletAddress } from "./solana/wallet";
import { fetchWalletTokenAccounts } from "./solana/heliusPositions";
import { Topbar } from "./ui/Topbar";
import MatchRail from "./ui/MatchRail";
import FuturesRail from "./ui/FuturesRail";
import PositionDrawer from "./ui/PositionDrawer";
import DisclosureFooter from "./ui/DisclosureFooter";
import { ManualEntryForm } from "./ui/ManualEntryForm";
import { DiscoveryStrip } from "./ui/DiscoveryStrip";
import { GlassCursor } from "./ui/GlassCursor";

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
    return (
        <SolanaWalletProvider>
            <Cockpit />
        </SolanaWalletProvider>
    );
}

function Cockpit() {
    const { address } = useWalletAddress();
    const { pasted } = usePasteAddress();
    const activePubkey = address ?? pasted;

    const [source, setSource] = useState<FixtureClient | null>(null);
    const [statsSource, setStatsSource] = useState<FixtureStatsClient | null>(null);
    const [sourceMode, setSourceMode] = useState<SourceMode>("fixture");
    const [sourceLabel, setSourceLabel] = useState<string>("");
    const [fallbackReason, setFallbackReason] = useState<string | null>(null);
    const [walletTokenCount, setWalletTokenCount] = useState<number | null>(null);
    const [discoveryCatalog, setDiscoveryCatalog] =
        useState<CatalogMarket[]>(catalogMarkets);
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
        if (data === null) return;
        const targets = Array.from(
            document.querySelectorAll<HTMLElement>(
                ".scroll-reveal, .futures-rail, .discovery-strip, .disclosure-footer",
            ),
        );
        if (targets.length === 0) return;

        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (reduced || typeof IntersectionObserver === "undefined") {
            for (const el of targets) el.setAttribute("data-revealed", "");
            return;
        }

        // A data attribute, not a class: React owns className and rewrites it
        // on re-render (e.g. when a card gains "is-expanded"), which would wipe
        // a class added here and fade the card back to opacity 0.
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        entry.target.setAttribute("data-revealed", "");
                        observer.unobserve(entry.target);
                    }
                }
            },
            { threshold: 0.08, rootMargin: "0px 0px -24px 0px" },
        );

        for (const el of targets) {
            observer.observe(el);
        }
        return () => observer.disconnect();
    }, [data]);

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
                setSourceMode(client.mode);
                setSourceLabel(client.getLabel());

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
                    if (!cancelled) {
                        setStatsSource(statsClient);
                    }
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

    useEffect(() => {
        if (source === null) {
            return;
        }
        let cancelled = false;
        const client = source;

        async function refreshForWallet(): Promise<void> {
            const [slate, tokens] = await Promise.all([
                loadLiveSlateWithFallback(activePubkey, client),
                activePubkey
                    ? fetchWalletTokenAccounts(activePubkey).catch(() => null)
                    : Promise.resolve(null),
            ]);
            if (cancelled) {
                return;
            }
            setSourceMode(slate.mode);
            setSourceLabel(slate.label);
            setFallbackReason(slate.fallbackReason);
            setWalletTokenCount(tokens ? tokens.length : null);
            setData({
                matches: slate.matches,
                positions: slate.positions,
                provenance: slate.provenance,
            });
        }

        void refreshForWallet();
        return () => {
            cancelled = true;
        };
    }, [source, activePubkey]);

    const dataRef = useRef(data);
    dataRef.current = data;

    const handlePoll = useCallback(
        async (signal: AbortSignal) => {
            const currentData = dataRef.current;
            const currentMatches = currentData?.matches ?? [];

            const discoveryPromise = loadDiscoveryCatalogWithFallback(
                currentMatches,
                catalogMarkets,
                "/api/polymarket",
                signal,
            ).then((res) => {
                if (!signal.aborted) {
                    setDiscoveryCatalog(res.catalog);
                }
            });

            const walletPromise =
                source !== null && activePubkey !== null
                    ? Promise.all([
                          loadLiveSlateWithFallback(activePubkey, source),
                          fetchWalletTokenAccounts(activePubkey).catch(() => null),
                      ]).then(([slate, tokens]) => {
                          if (signal.aborted) return;
                          setSourceMode(slate.mode);
                          setSourceLabel(slate.label);
                          setFallbackReason(slate.fallbackReason);
                          setWalletTokenCount(tokens ? tokens.length : null);
                          setData({
                              matches: slate.matches,
                              positions: slate.positions,
                              provenance: slate.provenance,
                          });
                      })
                    : Promise.resolve();

            const hasLiveMatch = currentMatches.some((m) => m.status === "LIVE");
            const statsPromise =
                hasLiveMatch && statsSource !== null
                    ? fetchLiveStatsForMatches(
                          currentMatches,
                          statsSource,
                          undefined,
                          signal,
                      ).then((updatedStats) => {
                          if (!signal.aborted) {
                              setStatsByMatch(updatedStats);
                          }
                      })
                    : Promise.resolve();

            await Promise.all([discoveryPromise, walletPromise, statsPromise]);
        },
        [source, activePubkey, statsSource],
    );

    const { lastSyncedTs } = useLivePolling({
        enabled: replayEnabled && source !== null,
        intervalMs: 20_000,
        onPoll: handlePoll,
    });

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
            <div className="app-shell">
                <div className="empty-state">
                    Could not load the fixture slate: {loadError}
                </div>
            </div>
        );
    }

    if (source === null || data === null) {
        return (
            <div className="app-shell">
                <div>Loading fixture slate...</div>
            </div>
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
        <>
            <GlassCursor />
            <aside className="hud-rail" aria-hidden="true">
                <span className="hud-cross top">+</span>
                <div className="hud-rail-meta">
                    <span className="hud-barcode" />
                    <span>&#x2715;</span>
                    <span className="hud-rail-vertical">Devnet / play money</span>
                    <span className="hud-rail-vertical">Read only cockpit</span>
                </div>
                <div className="hud-wordmark">Halftime</div>
                <span className="hud-cross bottom">+</span>
            </aside>
            <div className="app-shell">
                <Topbar
                    mode={sourceMode}
                    fixtureLabel={sourceLabel || source.getLabel()}
                    totalPnlCents={totalPnl}
                    walletTokenCount={walletTokenCount}
                    fallbackReason={fallbackReason}
                    lastSyncedTs={lastSyncedTs}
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
                    catalog={discoveryCatalog}
                />
                <DisclosureFooter
                    fixtureLabel={sourceLabel || source.getLabel()}
                    isFixture={sourceMode === "fixture"}
                />
            </div>
            {selected !== null && (
                <PositionDrawer
                    position={selected}
                    match={selectedMatch}
                    onClose={() => setSelected(null)}
                    provenanceRecord={selectedRecord}
                    provenanceSignature={provenanceSignature}
                />
            )}
        </>
    );
}
