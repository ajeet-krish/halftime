import type { Position } from "../data/source";

interface OnChainHoldingsProps {
    walletAddress: string | null;
    positions: Position[];
    onSelectPosition: (position: Position) => void;
}

function dollars(cents: bigint): string {
    const negative = cents < 0n;
    const magnitude = negative ? -cents : cents;
    const whole = magnitude / 100n;
    const frac = magnitude % 100n;
    const fracStr = frac < 10n ? `0${frac.toString()}` : frac.toString();
    return `${negative ? "-" : ""}$${whole.toString()}.${fracStr}`;
}

/**
 * Displays non-zero SPL token accounts discovered via Helius RPC for the
 * connected or pasted Solana wallet. Clicking any row opens PositionDrawer.
 */
export function OnChainHoldings({
    walletAddress,
    positions,
    onSelectPosition,
}: OnChainHoldingsProps) {
    if (walletAddress === null) {
        return null;
    }

    return (
        <section
            className="match-card onchain-holdings"
            aria-label="On-chain Helius SPL holdings"
        >
            <div className="match-header">
                <div className="match-teams">
                    <span className="team-abbr">On-chain SPL holdings</span>
                </div>
                <div className="match-meta">
                    <span className="competition">Helius devnet scan</span>
                    <span className="pos-sub">{positions.length} detected</span>
                </div>
            </div>
            {positions.length === 0 ? (
                <p className="onchain-empty">
                    0 non-zero SPL token accounts on devnet for this wallet.
                </p>
            ) : (
                positions.map((position, index) => (
                    <button
                        type="button"
                        className="position-row"
                        key={`${position.eventPubkey}:${index}`}
                        onClick={() => onSelectPosition(position)}
                    >
                        <span className="pos-side yes">{position.side}</span>
                        <span className="pos-market">
                            {position.marketQuestion ?? position.marketId}
                            <br />
                            <span className="pos-sub">{position.venue}</span>
                        </span>
                        <span className="pos-sub">{dollars(position.sizeCents)}</span>
                        <span className="pos-pnl">SPL</span>
                    </button>
                ))
            )}
        </section>
    );
}
