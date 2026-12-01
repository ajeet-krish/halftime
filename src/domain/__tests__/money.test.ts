import { describe, expect, test } from "vitest";

import {
    exposure_cents,
    format_cents_signed,
    max_payout_cents,
    parse_cents,
    parse_scaled,
    pnl_cents,
} from "../money";

interface PnlCase {
    label: string;
    entry: bigint;
    mark: bigint;
    size: bigint;
    expected: bigint;
}

/**
 * Hand computed table. Every expected value is derived with integer
 * arithmetic only: (mark - entry) * size divided by PRICE_SCALE (10000n)
 * using bigint division, which truncates toward zero. No float participates
 * in any step, and each row records the exact rational result next to the
 * stored integer so truncation behavior is visible.
 */
const pnlCases: PnlCase[] = [
    {
        label: "exact positive division: (6000 - 5000) * 10000 / 10000 = 1000",
        entry: 5000n,
        mark: 6000n,
        size: 10000n,
        expected: 1000n,
    },
    {
        label: "exact negative division: (4000 - 7000) * 5000 / 10000 = -1500",
        entry: 7000n,
        mark: 4000n,
        size: 5000n,
        expected: -1500n,
    },
    {
        label: "truncation case: entry 6200, mark 6150, size 2500 gives -125000 / 10000 = -12.5 stored as -12",
        entry: 6200n,
        mark: 6150n,
        size: 2500n,
        expected: -12n,
    },
    {
        label: "positive truncation: (10001 - 10000) * 5000 / 10000 = 0.5 stored as 0",
        entry: 10000n,
        mark: 10001n,
        size: 5000n,
        expected: 0n,
    },
    {
        label: "negative truncation toward zero: (4999 - 5000) * 2500 / 10000 = -0.25 stored as 0, floor would give -1",
        entry: 5000n,
        mark: 4999n,
        size: 2500n,
        expected: 0n,
    },
    {
        label: "irreducible fraction: (3456 - 3333) * 7777 / 10000 = 95.6571 stored as 95",
        entry: 3333n,
        mark: 3456n,
        size: 7777n,
        expected: 95n,
    },
    {
        label: "large negative loss truncates toward zero: (2000 - 8000) * 3333 / 10000 = -1999.8 stored as -1999, floor would give -2000",
        entry: 8000n,
        mark: 2000n,
        size: 3333n,
        expected: -1999n,
    },
    {
        label: "full dollar move on 100 dollar size: (10000 - 0) * 10000 / 10000 = 10000",
        entry: 0n,
        mark: 10000n,
        size: 10000n,
        expected: 10000n,
    },
];

describe("pnl_cents", () => {
    for (const pnlCase of pnlCases) {
        test(`returns an exact bigint: ${pnlCase.label}`, () => {
            const pnl = pnl_cents(pnlCase.entry, pnlCase.mark, pnlCase.size);
            expect(typeof pnl).toBe("bigint");
            expect(pnl).toBe(pnlCase.expected);
        });
    }
});

describe("format_cents_signed", () => {
    const formatCases: Array<{ input: bigint; expected: string }> = [
        { input: 123456n, expected: "+$1,234.56" },
        { input: -5n, expected: "-$0.05" },
        { input: 0n, expected: "$0.00" },
        { input: 100n, expected: "+$1.00" },
    ];

    for (const formatCase of formatCases) {
        test(`renders ${formatCase.input.toString()} as ${formatCase.expected}`, () => {
            expect(format_cents_signed(formatCase.input)).toBe(formatCase.expected);
        });
    }
});

describe("parse_cents", () => {
    test("accepts plain integer strings as a control", () => {
        expect(parse_cents("123456")).toBe(123456n);
        expect(parse_cents("-7")).toBe(-7n);
    });

    test("rejects decimals, exponents, empty strings, and padded strings", () => {
        const badInputs = ["1.5", "1e3", "", " 12"];
        for (const bad of badInputs) {
            expect(
                () => parse_cents(bad),
                `parse_cents should reject ${JSON.stringify(bad)}`,
            ).toThrow();
        }
    });
});

describe("parse_scaled", () => {
    test("rejects a 13 digit string and accepts the 12 digit boundary", () => {
        expect(() => parse_scaled("1234567890123")).toThrow();
        expect(parse_scaled("123456789012")).toBe(123456789012n);
        expect(parse_scaled("10000")).toBe(10000n);
    });
});

describe("exposure_cents", () => {
    test("computes notional in integer cents with truncation toward zero", () => {
        const truncated = exposure_cents(6150n, 2500n);
        expect(typeof truncated).toBe("bigint");
        // 6150 * 2500 = 15375000, / 10000 = 1537.5 stored as 1537
        expect(truncated).toBe(1537n);
        expect(exposure_cents(10000n, 10000n)).toBe(10000n);
        expect(exposure_cents(0n, 5000n)).toBe(0n);
    });
});

describe("max_payout_cents", () => {
    test("returns the size in cents unchanged", () => {
        expect(max_payout_cents(2500n)).toBe(2500n);
        expect(max_payout_cents(0n)).toBe(0n);
        expect(max_payout_cents(999999n)).toBe(999999n);
    });
});
