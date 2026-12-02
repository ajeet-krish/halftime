import { useState } from "react";

import type { ProvenanceRecord } from "../data/source";
import { verifyAnchorAgainstRecord } from "../solana/anchorRecord";
import type { AnchorVerifyResult } from "../solana/anchorRecord";
import { GENESIS_HASH, encodeMemo } from "../solana/provenance";
import { verifyLocal, verifyOnchain } from "../solana/verify";
import type { VerifyResult } from "../solana/verify";
import anchorProof from "../../fixtures/anchor-proof.json";

interface AnchorProof {
    signature: string;
    pda: string;
    programId: string;
    count: number;
    lastHashHex: string;
    authorityBase58: string;
    cluster: string;
    writtenAt: number;
}

const anchor = anchorProof as AnchorProof;

interface VerifyCardProps {
    /** Provenance record for this position's market, or null when unknown. */
    record: ProvenanceRecord | null;
    /** Devnet transaction signature from the fixture proof file, or null. */
    signature: string | null;
}

/**
 * Drawer section that summarizes a provenance record and runs a read-only
 * verification pass (on-chain when a signature is known, local memo
 * verification otherwise). Never builds or signs a transaction.
 */
export function VerifyCard({ record, signature }: VerifyCardProps) {
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<VerifyResult | null>(null);
    const [anchorResult, setAnchorResult] = useState<AnchorVerifyResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    if (record === null) {
        return null;
    }

    const onVerify = async (): Promise<void> => {
        if (running) return;
        setRunning(true);
        setResult(null);
        setAnchorResult(null);
        setError(null);
        const prevHash = record.priorHash === GENESIS_HASH ? null : record.priorHash;
        try {
            if (signature !== null) {
                setResult(await verifyOnchain(signature, record, prevHash));
                try {
                    const anchorCheck = await verifyAnchorAgainstRecord(
                        record,
                        anchor.pda,
                        anchor.authorityBase58,
                    );
                    setAnchorResult(anchorCheck);
                } catch {
                    setAnchorResult(null);
                }
            } else {
                const memo = await encodeMemo(record);
                setResult(await verifyLocal(memo, record, prevHash));
            }
        } catch (thrown) {
            setError(thrown instanceof Error ? thrown.message : String(thrown));
        } finally {
            setRunning(false);
        }
    };

    return (
        <section className="drawer-section">
            <h3>On-chain record</h3>
            <p className="pos-sub">Market: {record.marketId}</p>
            <p className="pos-sub">Outcome: {record.outcome}</p>
            <p className="pos-sub">Source: {record.source}</p>
            <p className="pos-sub">Timestamp: {new Date(record.timestamp).toISOString()}</p>
            <p className="pos-sub">Prior hash: {record.priorHash.slice(0, 8)}...</p>
            <p className="pos-sub">
                Anchor chain head (from proof file): count {anchor.count}, {anchor.pda.slice(0, 8)}...
            </p>
            <p>
                <button
                    type="button"
                    className="badge badge-devnet"
                    disabled={running}
                    onClick={onVerify}
                >
                    {running ? "Verifying..." : "Verify record"}
                </button>
            </p>
            <div aria-live="polite">
                {result !== null && (
                    <>
                        <p className={result.ok ? "verify-verdict ok" : "verify-verdict fail"}>
                            {result.ok ? "Verified" : "Verification failed"}
                        </p>
                        {result.explorerUrl !== null && (
                            <p>
                                <a
                                    className="authority-chip"
                                    href={result.explorerUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    View on explorer
                                </a>
                            </p>
                        )}
                        <div className="verify-checks">
                            {result.checks.map((check, index) => (
                                <p
                                    className={check.passed ? "pos-sub check-pass" : "pos-sub check-fail"}
                                    key={`${check.name}-${index}`}
                                >
                                    {check.passed ? "PASS" : "FAIL"} {check.name}: {check.detail}
                                </p>
                            ))}
                        </div>
                    </>
                )}
                {anchorResult !== null && (
                    <>
                        <p className={anchorResult.ok ? "verify-verdict ok" : "verify-verdict fail"}>
                            Anchor chain {anchorResult.ok ? "verified" : "mismatched"}
                        </p>
                        <div className="verify-checks">
                            {anchorResult.checks.map((check, index) => (
                                <p
                                    className={check.passed ? "pos-sub check-pass" : "pos-sub check-fail"}
                                    key={`anchor-${check.name}-${index}`}
                                >
                                    {check.passed ? "PASS" : "FAIL"} {check.name}: {check.detail}
                                </p>
                            ))}
                        </div>
                        {anchorResult.explorerUrl !== null && (
                            <p>
                                <a
                                    className="authority-chip"
                                    href={anchorResult.explorerUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    View chain head
                                </a>
                            </p>
                        )}
                    </>
                )}
                {error !== null && <p className="pos-sub">FAIL verify could not run: {error}</p>}
            </div>
        </section>
    );
}

export default VerifyCard;
