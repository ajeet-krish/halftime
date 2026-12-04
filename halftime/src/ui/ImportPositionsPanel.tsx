import { useState, type ChangeEvent, type MouseEvent } from "react";
import { parsePositionsCsv } from "../data/csvImport";
import { fetchPolymarketUserPositions } from "../data/polymarketPositions";
import type { Match, Position } from "../data/source";

interface ImportPositionsPanelProps {
    matches: Match[];
    onImport: (positions: Position[]) => void;
}

const SAMPLE_CSV =
    "question,match,side,size,entry_price,mark_price,venue\nArsenal to win vs Chelsea,Arsenal vs Chelsea,YES,25.00,0.55,0.62,polymarket";

export function ImportPositionsPanel({
    matches,
    onImport,
}: ImportPositionsPanelProps) {
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<"polymarket" | "csv">("polymarket");
    const [evmAddress, setEvmAddress] = useState("");
    const [csvText, setCsvText] = useState("");
    const [loading, setLoading] = useState(false);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const trackPointer = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    const handleFetchPolymarket = async () => {
        setErrorMsg(null);
        setStatusMsg(null);
        setLoading(true);
        try {
            const imported = await fetchPolymarketUserPositions(evmAddress, matches);
            if (imported.length === 0) {
                setStatusMsg("No open Polymarket positions found for this address.");
            } else {
                onImport(imported);
                setStatusMsg(`Imported ${imported.length} Polymarket position(s).`);
                setEvmAddress("");
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : String(err));
        } finally {
            setLoading(false);
        }
    };

    const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") {
                setCsvText(reader.result);
            }
        };
        reader.readAsText(file);
    };

    const handleImportCsv = () => {
        setErrorMsg(null);
        setStatusMsg(null);
        const { positions, errors } = parsePositionsCsv(csvText, matches);
        if (positions.length > 0) {
            onImport(positions);
            setStatusMsg(`Imported ${positions.length} CSV position(s).`);
            setCsvText("");
        }
        if (errors.length > 0) {
            setErrorMsg(errors.join("; "));
        }
    };

    return (
        <div className="import-panel-wrap">
            <button
                type="button"
                className="badge badge-devnet cta-glow"
                aria-expanded={open}
                onClick={() => setOpen((was) => !was)}
                onPointerMove={trackPointer}
            >
                Import positions (Polymarket / CSV)
            </button>
            {open && (
                <section
                    className="import-panel"
                    aria-label="Cross-venue position import"
                >
                    <div className="import-tabs" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === "polymarket"}
                            className={`mode-btn${tab === "polymarket" ? " is-active" : ""}`}
                            onClick={() => {
                                setTab("polymarket");
                                setErrorMsg(null);
                                setStatusMsg(null);
                            }}
                        >
                            Polymarket (0x...)
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === "csv"}
                            className={`mode-btn${tab === "csv" ? " is-active" : ""}`}
                            onClick={() => {
                                setTab("csv");
                                setErrorMsg(null);
                                setStatusMsg(null);
                            }}
                        >
                            CSV Upload / Paste
                        </button>
                    </div>

                    {tab === "polymarket" ? (
                        <div className="import-body">
                            <label htmlFor="poly-address">
                                Polygon / Polymarket address (read-only)
                            </label>
                            <div className="import-row">
                                <input
                                    id="poly-address"
                                    className="manual-input"
                                    type="text"
                                    placeholder="0x..."
                                    autoComplete="off"
                                    value={evmAddress}
                                    onChange={(e) => setEvmAddress(e.currentTarget.value)}
                                />
                                <button
                                    type="button"
                                    className="badge badge-devnet cta-glow"
                                    disabled={loading}
                                    onClick={() => void handleFetchPolymarket()}
                                    onPointerMove={trackPointer}
                                >
                                    {loading ? "Fetching..." : "Fetch positions"}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="import-body">
                            <label htmlFor="csv-upload">
                                Upload .csv or paste rows below
                            </label>
                            <input
                                id="csv-upload"
                                type="file"
                                accept=".csv,text/csv"
                                onChange={handleFileUpload}
                            />
                            <textarea
                                className="manual-input import-textarea"
                                rows={4}
                                placeholder={SAMPLE_CSV}
                                value={csvText}
                                onChange={(e) => setCsvText(e.currentTarget.value)}
                            />
                            <div className="import-row">
                                <button
                                    type="button"
                                    className="badge badge-devnet cta-glow"
                                    onClick={handleImportCsv}
                                    onPointerMove={trackPointer}
                                >
                                    Import CSV
                                </button>
                                <span className="pos-sub">
                                    Header: question,match,side,size,entry_price,mark_price,venue
                                </span>
                            </div>
                        </div>
                    )}

                    {statusMsg && <p className="import-status">{statusMsg}</p>}
                    {errorMsg && (
                        <p className="form-error" role="alert">
                            {errorMsg}
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}
