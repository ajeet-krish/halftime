import { useState, type CSSProperties, type FormEvent, type MouseEvent } from "react";
import type { Match, Position, Side } from "../data/source";

interface ManualEntryFormProps {
    matches: Match[];
    onAdd: (position: Position) => void;
}

const inputStyle: CSSProperties = {
    background: "var(--pitch)",
    border: "1px solid var(--line)",
    color: "var(--chalk)",
    padding: "8px 10px",
    borderRadius: "10px",
    fontFamily: "var(--font-data)",
    fontSize: "13px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
};

/**
 * Converts a plain dollar amount such as "25.05" to integer cents using bigint
 * arithmetic only. Throws when the input is not a decimal with at most two
 * fractional digits.
 */
export function dollarsToCents(input: string): bigint {
    if (!/^\d+(\.\d{1,2})?$/.test(input)) {
        throw new Error(
            `dollarsToCents: expected a decimal dollar amount, got "${input}"`
        );
    }
    const dotIndex = input.indexOf(".");
    if (dotIndex === -1) {
        return BigInt(input) * 100n;
    }
    const whole = BigInt(input.slice(0, dotIndex)) * 100n;
    const frac = BigInt(input.slice(dotIndex + 1).padEnd(2, "0"));
    return whole + frac;
}

/**
 * Converts a venue style price such as "0.55" to a scaled integer where 10000
 * equals $1.00, using bigint arithmetic only. Throws when the input is not a
 * decimal with at most four fractional digits.
 */
export function priceToScaled(input: string): bigint {
    if (!/^\d+(\.\d{1,4})?$/.test(input)) {
        throw new Error(
            `priceToScaled: expected a decimal price, got "${input}"`
        );
    }
    const dotIndex = input.indexOf(".");
    if (dotIndex === -1) {
        return BigInt(input) * 10000n;
    }
    const whole = BigInt(input.slice(0, dotIndex)) * 10000n;
    const frac = BigInt(input.slice(dotIndex + 1).padEnd(4, "0"));
    return whole + frac;
}

function parseOrNull(
    converter: (input: string) => bigint,
    raw: string
): bigint | null {
    try {
        return converter(raw);
    } catch {
        return null;
    }
}

/**
 * Tertiary manual entry panel: wallet import stays the primary path, so this
 * affordance is badged and every field it produces is marked unverified.
 * Sizes and prices are parsed with integer math only, never floats.
 */
export function ManualEntryForm({ matches, onAdd }: ManualEntryFormProps) {
    const [open, setOpen] = useState(false);
    const [question, setQuestion] = useState("");
    const [matchId, setMatchId] = useState("");
    const [side, setSide] = useState<Side>("YES");
    const [sizeDollars, setSizeDollars] = useState("");
    const [entryPrice, setEntryPrice] = useState("");
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmedQuestion = question.trim();
        if (trimmedQuestion === "") {
            setError("Enter what the bet is.");
            return;
        }
        if (matchId === "") {
            setError("Choose a match.");
            return;
        }
        const trimmedSize = sizeDollars.trim();
        if (trimmedSize === "") {
            setError("Enter a size in dollars.");
            return;
        }
        const sizeCents = parseOrNull(dollarsToCents, trimmedSize);
        if (sizeCents === null) {
            setError("Size must be dollars and cents like 25.00.");
            return;
        }
        if (sizeCents <= 0n) {
            setError("Size must be more than zero.");
            return;
        }
        const trimmedPrice = entryPrice.trim();
        if (trimmedPrice === "") {
            setError("Enter an entry price.");
            return;
        }
        const priceScaled = parseOrNull(priceToScaled, trimmedPrice);
        if (priceScaled === null) {
            setError("Entry price must be a decimal like 0.55.");
            return;
        }
        if (priceScaled > 10000n) {
            setError("Entry price must be from 0 to 1.");
            return;
        }

        const position: Position = {
            marketId: `manual-${Date.now()}`,
            matchId,
            eventPubkey: "manual-entry",
            side,
            sizeCents,
            entryPriceScaled: priceScaled.toString(),
            markPriceScaled: priceScaled.toString(),
            venue: "manual entry",
            resolutionAuthority: "Manual entry (unverified)",
            criteriaText: `${trimmedQuestion} (manual entry, unverified)`,
            disputeSignal: null,
            marketQuestion: trimmedQuestion,
            marketType: "MATCH_RESULT",
            resolvesWhen: "Set by you; not connected to a venue",
        };
        onAdd(position);
        setQuestion("");
        setMatchId("");
        setSide("YES");
        setSizeDollars("");
        setEntryPrice("");
        setError(null);
        setOpen(false);
    };

    const trackPointer = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    };

    return (
        <>
            <button
                type="button"
                className="badge badge-devnet cta-glow"
                aria-expanded={open}
                onClick={() => setOpen((wasOpen) => !wasOpen)}
                onPointerMove={trackPointer}
            >
                Add a position manually
            </button>
            {open && (
                <form
                    className="manual-form"
                    aria-label="Add a position manually"
                    onSubmit={handleSubmit}
                    noValidate
                >
                    <div className="field field-wide">
                        <label htmlFor="manual-question">What is the bet?</label>
                        <input
                            id="manual-question"
                            className="manual-input"
                            style={inputStyle}
                            type="text"
                            required
                            autoComplete="off"
                            value={question}
                            onChange={(e) => setQuestion(e.currentTarget.value)}
                        />
                    </div>
                    <div className="field">
                        <label htmlFor="manual-match">Match</label>
                        <select
                            id="manual-match"
                            className="manual-input"
                            style={inputStyle}
                            required
                            value={matchId}
                            onChange={(e) => setMatchId(e.currentTarget.value)}
                        >
                            <option value="" disabled>
                                Choose a match
                            </option>
                            {matches.map((match) => (
                                <option key={match.id} value={match.id}>
                                    {match.teamA} vs {match.teamB}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="field">
                        <label htmlFor="manual-side">Side</label>
                        <select
                            id="manual-side"
                            className="manual-input"
                            style={inputStyle}
                            value={side}
                            onChange={(e) => {
                                const value = e.currentTarget.value;
                                setSide(value === "NO" ? "NO" : "YES");
                            }}
                        >
                            <option value="YES">YES</option>
                            <option value="NO">NO</option>
                        </select>
                    </div>
                    <div className="field">
                        <label htmlFor="manual-size">Size in dollars</label>
                        <input
                            id="manual-size"
                            className="manual-input"
                            style={inputStyle}
                            type="text"
                            inputMode="decimal"
                            required
                            placeholder="25.00"
                            autoComplete="off"
                            value={sizeDollars}
                            onChange={(e) => setSizeDollars(e.currentTarget.value)}
                        />
                    </div>
                    <div className="field">
                        <label htmlFor="manual-price">
                            Entry price (0 to 1)
                        </label>
                        <input
                            id="manual-price"
                            className="manual-input"
                            style={inputStyle}
                            type="text"
                            inputMode="decimal"
                            required
                            placeholder="0.55"
                            autoComplete="off"
                            value={entryPrice}
                            onChange={(e) => setEntryPrice(e.currentTarget.value)}
                        />
                    </div>
                    {error !== null && (
                        <p className="form-error" role="alert">
                            {error}
                        </p>
                    )}
                    <button
                        type="submit"
                        className="badge badge-devnet manual-submit"
                    >
                        Add position
                    </button>
                    <p className="discovery-note manual-note">
                        Manual entries are unverified and stay in this session
                        only. Connected venues and wallet import are the primary
                        path.
                    </p>
                </form>
            )}
        </>
    );
}
