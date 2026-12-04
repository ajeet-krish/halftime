/**
 * CSV position importer for Halftime.
 *
 * Parses user-uploaded or pasted CSV rows with header:
 *   question,match,side,size,entry_price,mark_price,venue
 * using BigInt dollarsToCents / priceToScaled (zero floating point).
 */

import { dollarsToCents, priceToScaled } from "../ui/ManualEntryForm";
import { normalizeTeamName } from "./espnStatsClient";
import type { Match, Position, Side } from "./source";

function splitCsvLine(line: string): string[] {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === "," && !inQuotes) {
            cells.push(current.trim());
            current = "";
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
}

function resolveMatchId(matchCell: string, matches: Match[]): string | null {
    const trimmed = matchCell.trim();
    if (!trimmed) {
        return null;
    }
    const exact = matches.find((m) => m.id === trimmed);
    if (exact) {
        return exact.id;
    }
    const normCell = normalizeTeamName(trimmed);
    for (const match of matches) {
        const normA = normalizeTeamName(match.teamA);
        const normB = normalizeTeamName(match.teamB);
        if (
            normA.length > 0 &&
            normB.length > 0 &&
            normCell.includes(normA) &&
            normCell.includes(normB)
        ) {
            return match.id;
        }
    }
    return null;
}

/**
 * Parses CSV text into validated Position[] plus per-row error descriptions.
 */
export function parsePositionsCsv(
    csvText: string,
    matches: Match[],
): { positions: Position[]; errors: string[] } {
    const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

    if (lines.length === 0) {
        return { positions: [], errors: ["CSV is empty"] };
    }

    const headerCells = splitCsvLine(lines[0] ?? "").map((h) => h.toLowerCase());
    const hasHeader =
        headerCells.includes("question") || headerCells.includes("size");
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const colIndex = (name: string, fallback: number): number => {
        if (!hasHeader) return fallback;
        const idx = headerCells.indexOf(name);
        return idx >= 0 ? idx : -1;
    };

    const idxQuestion = colIndex("question", 0);
    const idxMatch = colIndex("match", 1);
    const idxSide = colIndex("side", 2);
    const idxSize = colIndex("size", 3);
    const idxEntry = colIndex("entry_price", 4);
    const idxMark = colIndex("mark_price", 5);
    const idxVenue = colIndex("venue", 6);

    const positions: Position[] = [];
    const errors: string[] = [];

    for (let i = 0; i < dataLines.length; i++) {
        const rowNum = hasHeader ? i + 2 : i + 1;
        const cells = splitCsvLine(dataLines[i] ?? "");
        const getCell = (idx: number) => (idx >= 0 ? (cells[idx] ?? "").trim() : "");

        const question = getCell(idxQuestion);
        const matchRaw = getCell(idxMatch);
        const sideRaw = getCell(idxSide).toUpperCase();
        const sizeRaw = getCell(idxSize);
        const entryRaw = getCell(idxEntry);
        const markRaw = getCell(idxMark) || entryRaw;
        const venue = getCell(idxVenue) || "csv-import";

        if (!question) {
            errors.push(`Row ${rowNum}: missing question`);
            continue;
        }
        if (sideRaw !== "YES" && sideRaw !== "NO") {
            errors.push(`Row ${rowNum}: side must be YES or NO`);
            continue;
        }

        let sizeCents: bigint;
        let entryScaled: bigint;
        let markScaled: bigint;
        try {
            sizeCents = dollarsToCents(sizeRaw);
            entryScaled = priceToScaled(entryRaw);
            markScaled = priceToScaled(markRaw);
        } catch (err) {
            errors.push(
                `Row ${rowNum}: ${err instanceof Error ? err.message : "invalid number"}`,
            );
            continue;
        }

        if (sizeCents <= 0n) {
            errors.push(`Row ${rowNum}: size must be greater than 0`);
            continue;
        }
        if (
            entryScaled <= 0n ||
            entryScaled >= 10000n ||
            markScaled <= 0n ||
            markScaled >= 10000n
        ) {
            errors.push(`Row ${rowNum}: prices must be between 0 and 1`);
            continue;
        }

        const matchId = resolveMatchId(matchRaw, matches);
        positions.push({
            marketId: `csv-${Date.now()}-${i}`,
            matchId,
            eventPubkey: `csv-${rowNum}`,
            side: sideRaw as Side,
            sizeCents,
            entryPriceScaled: entryScaled.toString(),
            markPriceScaled: markScaled.toString(),
            venue,
            resolutionAuthority: `${venue} (CSV import)`,
            criteriaText: question,
            disputeSignal: null,
            marketQuestion: question,
            marketType: matchId ? "MATCH_RESULT" : "PROP",
        });
    }

    return { positions, errors };
}
