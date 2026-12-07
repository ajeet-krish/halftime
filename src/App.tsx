import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import proofJson from "../fixtures/provenance-proof.json";
import anchorProofJson from "../fixtures/anchor-proof.json";
import catalogJson from "../fixtures/discovery-catalog.json";
import { FixtureClient, loadDefaultFixture } from "./data/fixtureClient";
import { loadLiveSlateWithFallback } from "./data/liveClient";
import {
    FixtureStatsClient,
    loadDefaultFixtureStats,
} from "./data/fixtureStatsClient";
import {
    fetchEspnMatchSummary,
    fetchLiveStatsForMatches,
} from "./data/espnStatsClient";
import {
    BOARD_LEAGUES,
    fetchTodaysLiveSoccerBoard,
    type LiveSoccerFixture,
} from "./data/espnBoard";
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
import {
    fetchWalletTokenAccounts,
    mapTokenBalancesToPositions,
} from "./solana/heliusPositions";
import { RPC_URL } from "./solana/config";
import {
    createSolanaAccountWatcher,
    deriveSolanaWsUrl,
    type WsConnectionStatus,
} from "./solana/heliusWs";
import { Topbar } from "./ui/Topbar";
import type { FeedHealth } from "./ui/FeedStatusBar";
import { LiveSoccerBoard } from "./ui/LiveSoccerBoard";
import { ForecastsTicker } from "./ui/ForecastsTicker";
import { OnChainHoldings } from "./ui/OnChainHoldings";
import { ImportPositionsPanel } from "./ui/ImportPositionsPanel";
import MatchRail from "./ui/MatchRail";
import FuturesRail from "./ui/FuturesRail";
import PositionDrawer from "./ui/PositionDrawer";
import DisclosureFooter from "./ui/DisclosureFooter";
import { ManualEntryForm } from "./ui/ManualEntryForm";
import { DiscoveryStrip } from "./ui/DiscoveryStrip";
import { GlassCursor } from "./ui/GlassCursor";
import { SearchFilterBar } from "./ui/SearchFilterBar";
import { ToastStack, type ToastItem, type ToastTone } from "./ui/ToastStack";
import { PanelRightIcon } from "./ui/Icons";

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
const anchorProof = anchorProofJson as { pda: string };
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
    const [splPositions, setSplPositions] = useState<Position[]>([]);
    const [importedPositions, setImportedPositions] = useState<Position[]>([]);
    const [viewMode, setViewMode] = useState<"demo" | "live-board">("demo");
    const [liveFixtures, setLiveFixtures] = useState<LiveSoccerFixture[]>([]);
    const [boardLoading, setBoardLoading] = useState(false);
    const [heliusWsStatus, setHeliusWsStatus] =
        useState<WsConnectionStatus>("idle");
    const [heliusRpcHealth, setHeliusRpcHealth] = useState<FeedHealth>({
        status: "idle",
        detail: "Waiting for wallet or provenance verify",
    });
    const [espnHealth, setEspnHealth] = useState<FeedHealth>({
        status: "idle",
        detail: "Waiting for initial sync",
    });
    const [polymarketHealth, setPolymarketHealth] = useState<FeedHealth>({
        status: "idle",
        detail: "Waiting for initial sync",
    });
    const [jupiterHealth, setJupiterHealth] = useState<FeedHealth>({
        status: "idle",
        detail: "Connect or paste a Solana wallet to query Jupiter",
    });
    const [discoveryCatalog, setDiscoveryCatalog] =
        useState<CatalogMarket[]>(catalogMarkets);
    const [data, setData] = useState<SlateData | null>(null);
    const [selected, setSelected] = useState<Position | null>(null);
    const [manualPositions, setManualPositions] = useState<Position[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [statsByMatch, setStatsByMatch] = useState<
        Record<string, MatchStats | null>
    >({});
    const [loadingStatsMatchId, setLoadingStatsMatchId] = useState<string | null>(
        null,
    );
    const [searchQuery, setSearchQuery] = useState("");
    const [activeLeague, setActiveLeague] = useState("ALL");
    const [liveOnly, setLiveOnly] = useState(false);
    const [railCollapsed, setRailCollapsed] = useState(false);
    const [focusMatchId, setFocusMatchId] = useState<string | null>(null);
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

    const dismissToast = useCallback((id: string) => {
        const timer = toastTimersRef.current.get(id);
        if (timer !== undefined) {
            clearTimeout(timer);
            toastTimersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const pushToast = useCallback(
        (message: string, tone: ToastTone = "volt") => {
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
            const timer = setTimeout(() => {
                dismissToast(id);
            }, 3200);
            toastTimersRef.current.set(id, timer);
        },
        [dismissToast],
    );

    useEffect(() => {
        const timers = toastTimersRef.current;
        return () => {
            for (const timer of timers.values()) {
                clearTimeout(timer);
            }
            timers.clear();
        };
    }, []);

    useEffect(() => {
        if (data === null) return;
        const topbar = document.querySelector<HTMLElement>(".topbar");
        if (topbar === null) return;
        const updateOffset = () => {
            document.documentElement.style.setProperty(
                "--score-strip-top",
                `${Math.ceil(topbar.offsetHeight) + 18}px`,
            );
        };
        updateOffset();
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(updateOffset);
        ro.observe(topbar);
        return () => ro.disconnect();
    }, [data]);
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
    }, [data, viewMode, searchQuery, activeLeague, liveOnly]);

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
                        setStatsByMatch((prev) => ({
                            ...Object.fromEntries(entries),
                            ...prev,
                        }));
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
            setSplPositions(tokens ? mapTokenBalancesToPositions(tokens) : []);
            if (activePubkey) {
                setHeliusRpcHealth(
                    tokens !== null
                        ? {
                              status: "live",
                              detail: `Scanned ${tokens.length} SPL account(s)`,
                          }
                        : {
                              status: "fallback",
                              detail: "Helius RPC scan failed",
                          },
                );
                setJupiterHealth(
                    slate.mode === "live"
                        ? { status: "live", detail: "Live Jupiter positions" }
                        : {
                              status: "fallback",
                              detail: slate.fallbackReason ?? "Fixture fallback",
                          },
                );
            } else {
                setHeliusRpcHealth({
                    status: "idle",
                    detail: "Connect or paste a Solana wallet",
                });
                setJupiterHealth({
                    status: "idle",
                    detail: "Connect or paste a Solana wallet to query Jupiter",
                });
            }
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
    const viewModeRef = useRef(viewMode);
    viewModeRef.current = viewMode;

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
                if (signal.aborted) return;
                setDiscoveryCatalog(res.catalog);
                setPolymarketHealth(
                    res.isLive
                        ? { status: "live", detail: "Polymarket Gamma live" }
                        : {
                              status: "fallback",
                              detail: "Using fixture discovery catalog",
                          },
                );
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
                          setSplPositions(
                              tokens ? mapTokenBalancesToPositions(tokens) : [],
                          );
                          setHeliusRpcHealth(
                              tokens !== null
                                  ? {
                                        status: "live",
                                        detail: `Scanned ${tokens.length} SPL account(s)`,
                                    }
                                  : {
                                        status: "fallback",
                                        detail: "Helius RPC scan failed",
                                    },
                          );
                          setJupiterHealth(
                              slate.mode === "live"
                                  ? {
                                        status: "live",
                                        detail: "Live Jupiter positions",
                                    }
                                  : {
                                        status: "fallback",
                                        detail:
                                            slate.fallbackReason ??
                                            "Fixture fallback",
                                    },
                          );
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
                              setStatsByMatch((prev) => ({
                                  ...prev,
                                  ...updatedStats,
                              }));
                          }
                      })
                    : Promise.resolve();

            const boardPromise =
                viewModeRef.current === "live-board"
                    ? (() => {
                          setBoardLoading(true);
                          return fetchTodaysLiveSoccerBoard(
                              BOARD_LEAGUES,
                              "/api/polymarket",
                              signal,
                          )
                              .then((res) => {
                                  if (signal.aborted) return;
                                  setLiveFixtures(res.fixtures);
                                  setEspnHealth(
                                      res.espnOk
                                          ? {
                                                status: "live",
                                                detail: `${res.fixtures.length} ESPN fixtures loaded`,
                                            }
                                          : {
                                                status: "fallback",
                                                detail: "ESPN scoreboard unavailable",
                                            },
                                  );
                                  setPolymarketHealth(
                                      res.polymarketOk
                                          ? {
                                                status: "live",
                                                detail: "Polymarket Gamma live",
                                            }
                                          : {
                                                status: "fallback",
                                                detail: "Polymarket Gamma unavailable",
                                            },
                                  );
                              })
                              .finally(() => {
                                  if (!signal.aborted) setBoardLoading(false);
                              });
                      })()
                    : Promise.resolve();

            await Promise.all([
                discoveryPromise,
                walletPromise,
                statsPromise,
                boardPromise,
            ]);
        },
        [source, activePubkey, statsSource],
    );

    const { lastSyncedTs, isPolling, triggerNow } = useLivePolling({
        enabled: replayEnabled && source !== null,
        intervalMs: 20_000,
        immediate: true,
        onPoll: handlePoll,
    });

    const triggerNowRef = useRef(triggerNow);
    triggerNowRef.current = triggerNow;

    useEffect(() => {
        if (!replayEnabled) {
            return;
        }
        const pubkeys = [anchorProof.pda];
        if (activePubkey) {
            pubkeys.push(activePubkey);
        }
        const env = import.meta.env as Record<string, string | undefined>;
        const wsUrl = deriveSolanaWsUrl(RPC_URL, env.VITE_SOLANA_WS_URL);
        const watcher = createSolanaAccountWatcher({
            wsUrl,
            pubkeys,
            onAccountChange: () => {
                triggerNowRef.current();
            },
            onStatusChange: setHeliusWsStatus,
        });
        watcher.start();
        return () => watcher.stop();
    }, [replayEnabled, activePubkey]);

    useEffect(() => {
        if (viewMode === "live-board" && replayEnabled) {
            triggerNowRef.current();
        }
    }, [viewMode, replayEnabled]);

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
        return applyReplay(
            [...data.positions, ...manualPositions, ...importedPositions],
            replay,
        );
    }, [data, manualPositions, importedPositions, replay]);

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

    const availableLeagues = useMemo<string[]>(() => {
        const set = new Set<string>();
        if (viewMode === "live-board") {
            for (const f of liveFixtures) {
                if (f.match.competition) set.add(f.match.competition);
            }
        } else {
            for (const g of result.groups) {
                if (g.match.competition) set.add(g.match.competition);
            }
        }
        return Array.from(set);
    }, [viewMode, liveFixtures, result.groups]);

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const hasActiveFilters =
        normalizedQuery !== "" || activeLeague !== "ALL" || liveOnly;

    const clearFilters = useCallback(() => {
        setSearchQuery("");
        setActiveLeague("ALL");
        setLiveOnly(false);
    }, []);

    const filteredResult = useMemo<GroupingResult>(() => {
        if (!hasActiveFilters) return result;
        const matchesQuery = (text: string) =>
            normalizedQuery === "" || text.toLowerCase().includes(normalizedQuery);

        const groups = result.groups.filter(({ match, positions }) => {
            if (liveOnly && match.status !== "LIVE") return false;
            if (activeLeague !== "ALL" && match.competition !== activeLeague) return false;
            if (normalizedQuery === "") return true;
            if (
                matchesQuery(match.teamA) ||
                matchesQuery(match.teamB) ||
                matchesQuery(match.competition)
            ) {
                return true;
            }
            return positions.some(
                (p) =>
                    matchesQuery(p.marketId) ||
                    matchesQuery(p.marketQuestion ?? "") ||
                    matchesQuery(p.venue),
            );
        });

        const tournamentGroups =
            activeLeague === "ALL" && !liveOnly
                ? result.tournamentGroups.filter((t) => {
                      if (normalizedQuery === "") return true;
                      return (
                          matchesQuery(t.tournamentId) ||
                          t.positions.some(
                              (p) =>
                                  matchesQuery(p.marketId) ||
                                  matchesQuery(p.marketQuestion ?? "") ||
                                  matchesQuery(p.venue),
                          )
                      );
                  })
                : [];

        const unmatched =
            activeLeague === "ALL" && !liveOnly
                ? result.unmatched.filter(
                      (p) =>
                          normalizedQuery === "" ||
                          matchesQuery(p.marketId) ||
                          matchesQuery(p.marketQuestion ?? "") ||
                          matchesQuery(p.venue),
                  )
                : [];

        return { groups, tournamentGroups, unmatched };
    }, [result, hasActiveFilters, normalizedQuery, activeLeague, liveOnly]);

    const filteredLiveFixtures = useMemo<LiveSoccerFixture[]>(() => {
        if (!hasActiveFilters) return liveFixtures;
        return liveFixtures.filter(({ match, markets }) => {
            if (liveOnly && match.status !== "LIVE") return false;
            if (activeLeague !== "ALL" && match.competition !== activeLeague) return false;
            if (normalizedQuery === "") return true;
            if (
                match.teamA.toLowerCase().includes(normalizedQuery) ||
                match.teamB.toLowerCase().includes(normalizedQuery) ||
                match.competition.toLowerCase().includes(normalizedQuery)
            ) {
                return true;
            }
            return markets.some((m) =>
                m.question.toLowerCase().includes(normalizedQuery),
            );
        });
    }, [liveFixtures, hasActiveFilters, normalizedQuery, activeLeague, liveOnly]);

    const liveMatchCount = useMemo(
        () =>
            viewMode === "live-board"
                ? liveFixtures.filter((f) => f.match.status === "LIVE").length
                : effectiveMatches.filter((m) => m.status === "LIVE").length,
        [viewMode, liveFixtures, effectiveMatches],
    );

    const clearExternalFocus = useCallback(() => {
        setFocusMatchId(null);
    }, []);

    const handleExpandLiveMatch = useCallback(
        async (match: Match) => {
            if (!match.id.startsWith("espn-")) {
                return;
            }
            if (statsByMatch[match.id] !== undefined && statsByMatch[match.id] !== null) {
                return;
            }
            const espnId = match.id.slice(5);
            setLoadingStatsMatchId(match.id);
            const liveStats = await fetchEspnMatchSummary(espnId, match.id);
            setLoadingStatsMatchId((curr) => (curr === match.id ? null : curr));
            if (liveStats !== null) {
                setStatsByMatch((prev) => ({
                    ...prev,
                    [match.id]: liveStats,
                }));
            }
        },
        [statsByMatch],
    );
    const totalFilterCount =
        viewMode === "live-board" ? liveFixtures.length : result.groups.length;
    const shownFilterCount =
        viewMode === "live-board"
            ? filteredLiveFixtures.length
            : filteredResult.groups.length;

    if (loadError !== null) {
        return (
            <div className="app-shell">
                <div className="empty-state-card">
                    Could not load the fixture slate: {loadError}
                </div>
            </div>
        );
    }

    if (source === null || data === null) {
        return (
            <div className="app-shell">
                <div className="match-grid" aria-label="Loading fixture slate">
                    {[0, 1, 2, 3].map((i) => (
                        <div className="skeleton-card" key={i} aria-hidden="true">
                            <div className="glass-skeleton sk-row" />
                            <div className="glass-skeleton sk-row sm" />
                            <div className="glass-skeleton sk-row lg" />
                        </div>
                    ))}
                </div>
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
            <button
                type="button"
                className="hud-rail-toggle"
                aria-label={railCollapsed ? "Show telemetry rail" : "Hide telemetry rail"}
                aria-expanded={!railCollapsed}
                title={railCollapsed ? "Show telemetry rail" : "Hide telemetry rail"}
                onClick={() => setRailCollapsed((c) => !c)}
            >
                <PanelRightIcon width={15} height={15} />
            </button>
            <aside
                className={`hud-rail${railCollapsed ? " is-collapsed" : ""}`}
                aria-hidden="true"
            >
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
                    viewMode={viewMode}
                    onViewModeChange={(mode) => {
                        setViewMode(mode);
                        setActiveLeague("ALL");
                    }}
                    liveCount={liveMatchCount}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    isSyncing={isPolling || boardLoading}
                    onSyncNow={() => {
                        pushToast("Syncing live feeds...", "cyan");
                        triggerNow();
                    }}
                    onCopyAddress={(addr) =>
                        pushToast(
                            `Copied ${addr.slice(0, 4)}...${addr.slice(-4)}`,
                            "volt",
                        )
                    }
                />
                <SearchFilterBar
                    query={searchQuery}
                    activeLeague={activeLeague}
                    onLeagueChange={setActiveLeague}
                    leagues={availableLeagues}
                    liveOnly={liveOnly}
                    onLiveOnlyChange={setLiveOnly}
                    resultCount={shownFilterCount}
                    totalCount={totalFilterCount}
                    mode={sourceMode}
                    fixtureLabel={sourceLabel || source.getLabel()}
                    fallbackReason={fallbackReason}
                    lastSyncedTs={lastSyncedTs}
                    feeds={{
                        heliusRpc: heliusRpcHealth,
                        heliusWs: heliusWsStatus,
                        espn: espnHealth,
                        polymarket: polymarketHealth,
                        jupiter: jupiterHealth,
                    }}
                />
                <ForecastsTicker
                    matches={effectiveMatches}
                    positions={effectivePositions}
                    catalog={discoveryCatalog}
                    onSelectMatch={(matchId) => {
                        if (viewMode !== "demo") {
                            setViewMode("demo");
                        }
                        setFocusMatchId(matchId);
                    }}
                />
                {viewMode === "live-board" ? (
                    <LiveSoccerBoard
                        fixtures={filteredLiveFixtures}
                        loading={boardLoading}
                        statsByMatch={statsByMatch}
                        loadingStatsMatchId={loadingStatsMatchId}
                        onExpandMatch={(match) => {
                            void handleExpandLiveMatch(match);
                        }}
                        hasActiveFilters={hasActiveFilters}
                        onClearFilters={clearFilters}
                    />
                ) : (
                    <>
                        <MatchRail
                            result={filteredResult}
                            onSelectPosition={setSelected}
                            statsByMatch={statsByMatch}
                            exposure={exposure ?? undefined}
                            hasActiveFilters={hasActiveFilters}
                            onClearFilters={clearFilters}
                            externalFocusMatchId={focusMatchId}
                            onExternalFocusHandled={clearExternalFocus}
                        />
                        <OnChainHoldings
                            walletAddress={activePubkey}
                            positions={splPositions}
                            onSelectPosition={setSelected}
                        />
                        <FuturesRail
                            result={filteredResult}
                            exposure={exposure ?? undefined}
                            onSelectPosition={setSelected}
                        />
                    </>
                )}
                <div className="entry-actions-row">
                    <ManualEntryForm
                        matches={data.matches}
                        onAdd={(position) => {
                            setManualPositions((prev) => [...prev, position]);
                            pushToast("Position added to slate", "mint");
                        }}
                    />
                    <ImportPositionsPanel
                        matches={data.matches}
                        onImport={(positions) => {
                            setImportedPositions((prev) => [...prev, ...positions]);
                            pushToast(
                                `Imported ${positions.length} position(s)`,
                                "mint",
                            );
                        }}
                    />
                </div>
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
            <ToastStack toasts={toasts} onDismiss={dismissToast} />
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
