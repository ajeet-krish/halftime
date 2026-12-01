import { useEffect, useMemo, useState } from "react";

import { FixtureClient, loadDefaultFixture } from "./data/fixtureClient";
import type { Match, Position } from "./data/source";
import { groupPositions } from "./domain/grouping";
import type { GroupingResult } from "./domain/grouping";
import { pnl_cents, parse_scaled } from "./domain/money";
import { Topbar } from "./ui/Topbar";
import MatchRail from "./ui/MatchRail";
import PositionDrawer from "./ui/PositionDrawer";
import DisclosureFooter from "./ui/DisclosureFooter";

interface SlateData {
    matches: Match[];
    positions: Position[];
}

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
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;

        async function boot(): Promise<void> {
            try {
                const client = await loadDefaultFixture();
                if (cancelled) {
                    return;
                }
                setSource(client);

                const [matches, positions] = await Promise.all([
                    client.getMatches(),
                    client.getPositions(),
                ]);
                if (cancelled) {
                    return;
                }
                setData({ matches, positions });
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

    const result = useMemo<GroupingResult>(() => {
        if (data === null) {
            return { groups: [], unmatched: [] };
        }
        return groupPositions(data.matches, data.positions);
    }, [data]);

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
        return total;
    }, [data, result]);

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
            : (data.matches.find((match) => match.id === selected.matchId) ??
              null);

    return (
        <div className="app-shell">
            <Topbar
                mode={source.mode}
                fixtureLabel={source.getLabel()}
                totalPnlCents={totalPnl}
            />
            <MatchRail result={result} onSelectPosition={setSelected} />
            <DisclosureFooter
                fixtureLabel={source.getLabel()}
                isFixture={source.mode === "fixture"}
            />
            {selected !== null && (
                <PositionDrawer
                    position={selected}
                    match={selectedMatch}
                    onClose={() => setSelected(null)}
                />
            )}
        </div>
    );
}
