import { format_cents_signed } from "../domain/money";
import type { SourceMode } from "../data/source";

interface TopbarProps {
    mode: SourceMode;
    fixtureLabel: string;
    totalPnlCents: bigint;
}

export function Topbar(props: TopbarProps) {
    const pnlClass =
        props.totalPnlCents > 0n
            ? "slate-pnl-value pos"
            : props.totalPnlCents < 0n
              ? "slate-pnl-value neg"
              : "slate-pnl-value";

    return (
        <header className="topbar">
            <div className="brand">Sideline</div>
            <div className="badges">
                {props.mode === "fixture" && (
                    <span className="badge badge-fixture" title={props.fixtureLabel}>
                        Fixture data
                    </span>
                )}
                {props.mode === "live" && (
                    <span className="badge badge-devnet">Live mode</span>
                )}
                <span className="badge badge-devnet">Devnet play money</span>
            </div>
            <div className="slate-pnl">
                <div className="slate-pnl-label">This slate</div>
                <div className={pnlClass}>{format_cents_signed(props.totalPnlCents)}</div>
            </div>
        </header>
    );
}
