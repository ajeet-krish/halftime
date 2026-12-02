/**
 * Integer cents money math for Halftime.
 *
 * Every value is a bigint. Floats and doubles never participate in money
 * calculations, per the project convention. Formatting is the only place a
 * human readable decimal string appears, and it is derived from integer math.
 *
 * Ported from the settlement-race money engine and extended with scaled price
 * helpers for prediction market positions.
 */

/** Currencies traded in this project. */
export type Currency = "USD";

/**
 * Price scale for market prices: 10000 equals a price of $1.00. All scaled
 * price inputs (entry, mark) are bigint integers on this scale.
 */
export const PRICE_SCALE = 10000n;

const INTEGER_STRING = /^-?\d+$/;

/**
 * Upper bound on the accepted digit string length for cent amounts, sign
 * included. Twenty characters already exceeds the unsigned 64 bit range, so
 * anything longer is rejected before BigInt() ever runs, keeping parsing cost
 * bounded on untrusted input. Negative sign handling is unchanged.
 */
const MAX_INPUT_LENGTH = 20;

/**
 * Upper bound on the accepted digit string length for scaled price strings.
 * Twelve digits fits well inside the signed 64 bit range while covering any
 * realistic scaled price, and it keeps parsing cost bounded on untrusted
 * input the same way MAX_INPUT_LENGTH does for cents.
 */
const MAX_SCALED_LENGTH = 12;

/**
 * Parse a decimal integer string (for example "123456") into cents.
 *
 * Accepts an optional leading minus sign. Rejects decimals, exponents,
 * separators, whitespace, empty strings, mixed content, and digit strings
 * longer than MAX_INPUT_LENGTH characters.
 *
 * @throws Error when the input is not a plain integer string, or when it is
 * longer than MAX_INPUT_LENGTH characters.
 */
export function parse_cents(s: string): bigint {
    if (typeof s !== "string" || !INTEGER_STRING.test(s)) {
        throw new Error(`parse_cents: not an integer string: ${JSON.stringify(s)}`);
    }
    if (s.length > MAX_INPUT_LENGTH) {
        throw new Error(
            `parse_cents: integer string of length ${s.length} exceeds the ${MAX_INPUT_LENGTH} character limit`,
        );
    }
    return BigInt(s);
}

/**
 * Parse a decimal integer string into a scaled price on the PRICE_SCALE
 * (for example "10000" for $1.00).
 *
 * Same rules as parse_cents: accepts an optional leading minus sign and
 * rejects decimals, exponents, separators, whitespace, empty strings, mixed
 * content, and digit strings longer than MAX_SCALED_LENGTH characters.
 *
 * @throws Error when the input is not a plain integer string, or when it is
 * longer than MAX_SCALED_LENGTH characters.
 */
export function parse_scaled(s: string): bigint {
    if (typeof s !== "string" || !INTEGER_STRING.test(s)) {
        throw new Error(`parse_scaled: not an integer string: ${JSON.stringify(s)}`);
    }
    if (s.length > MAX_SCALED_LENGTH) {
        throw new Error(
            `parse_scaled: integer string of length ${s.length} exceeds the ${MAX_SCALED_LENGTH} character limit`,
        );
    }
    return BigInt(s);
}

/** Add two cent amounts. bigint addition cannot overflow, so this never fails. */
export function add(a: bigint, b: bigint): bigint {
    return a + b;
}

/**
 * Subtract b from a, returning an Error instead of a negative amount.
 *
 * Returns the non negative difference as a bigint, or an Error describing the
 * would be negative result. Callers must check `instanceof Error`.
 */
export function sub_checked(a: bigint, b: bigint): bigint | Error {
    const difference = a - b;
    if (difference < 0n) {
        return new Error(
            `sub_checked: negative result (${a.toString()} - ${b.toString()})`,
        );
    }
    return difference;
}

/**
 * Unrealized profit and loss in integer cents for a position.
 *
 * Computes `(mark_scaled - entry_scaled) * size_cents / PRICE_SCALE` using
 * bigint arithmetic only. Bigint division truncates toward zero, so a
 * positive PnL loses any fractional cent and a negative PnL rounds toward
 * zero as well (for example -1n / 100n is 0n, not -1n). Callers that need
 * conservative rounding must adjust the result themselves.
 *
 * @param entry_scaled Entry price on the PRICE_SCALE.
 * @param mark_scaled Current mark price on the PRICE_SCALE.
 * @param size_cents Position size in integer cents.
 * @returns Signed PnL in integer cents, possibly negative.
 */
export function pnl_cents(entry_scaled: bigint, mark_scaled: bigint, size_cents: bigint): bigint {
    return (mark_scaled - entry_scaled) * size_cents / PRICE_SCALE;
}

/**
 * Current notional exposure in integer cents: `mark_scaled * size_cents /
 * PRICE_SCALE`.
 *
 * Uses bigint division, which truncates toward zero. The result is never
 * negative for a non negative size.
 *
 * @param mark_scaled Current mark price on the PRICE_SCALE.
 * @param size_cents Position size in integer cents.
 * @returns Notional value in integer cents.
 */
export function exposure_cents(mark_scaled: bigint, size_cents: bigint): bigint {
    return mark_scaled * size_cents / PRICE_SCALE;
}

/**
 * Maximum payout in integer cents for a YES or NO outcome token.
 *
 * Outcome tokens redeem for $1.00 per share at settlement, so one cent of
 * size buys one cent of payout at the $1.00 redemption price. The maximum
 * payout therefore equals the size in cents exactly, and the size itself is
 * returned unchanged.
 *
 * @param size_cents Position size in integer cents.
 * @returns Maximum payout in integer cents, equal to size_cents.
 */
export function max_payout_cents(size_cents: bigint): bigint {
    return size_cents;
}

/**
 * Format cents as a grouped decimal string with currency code.
 *
 * @example fmt(123456n, "USD") // "1,234.56 USD"
 */
export function fmt(cents: bigint, cry: Currency): string {
    const negative = cents < 0n;
    const absolute = negative ? -cents : cents;
    const whole = absolute / 100n;
    const frac = absolute % 100n;
    const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const sign = negative ? "-" : "";
    return `${sign}${grouped}.${frac.toString().padStart(2, "0")} ${cry}`;
}

/**
 * Format a signed amount as a plain dollar string with a leading sign.
 *
 * Pure integer math: the sign is chosen by comparing against zero and the
 * fractional part is padded to two digits. Zero has no sign.
 *
 * @example format_cents_signed(123456n) // "+$1,234.56"
 * @example format_cents_signed(-5n) // "-$0.05"
 * @example format_cents_signed(0n) // "$0.00"
 */
export function format_cents_signed(cents: bigint): string {
    const negative = cents < 0n;
    const absolute = negative ? -cents : cents;
    const whole = absolute / 100n;
    const frac = absolute % 100n;
    const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const body = `$${grouped}.${frac.toString().padStart(2, "0")}`;
    if (negative) {
        return `-${body}`;
    }
    if (cents === 0n) {
        return body;
    }
    return `+${body}`;
}

/**
 * Format integer cents as a plain "$X.XX" string with no thousands grouping
 * and no plus sign, using bigint only.
 *
 * Negative amounts render with a leading minus and the "$" after it, for
 * example "-$0.05". Zero renders as "$0.00". The fractional part is always
 * padded to two digits.
 *
 * @example dollars(123456n) // "$1234.56"
 * @example dollars(-5n) // "-$0.05"
 * @example dollars(0n) // "$0.00"
 */
export function dollars(cents: bigint): string {
    const negative = cents < 0n;
    const absolute = negative ? -cents : cents;
    const whole = absolute / 100n;
    const frac = absolute % 100n;
    const sign = negative ? "-" : "";
    return `${sign}$${whole.toString()}.${frac.toString().padStart(2, "0")}`;
}

/**
 * Unrealized profit and loss in integer cents from scaled price strings.
 *
 * Parses both price strings with parse_scaled (same validation and length
 * bounds as other scaled inputs) and delegates to pnl_cents, so the result
 * is the signed truncated bigint PnL described there.
 *
 * @param entryScaled Entry price on the PRICE_SCALE, decimal integer string.
 * @param markScaled Current mark price on the PRICE_SCALE, decimal integer string.
 * @param sizeCents Position size in integer cents.
 * @returns Signed PnL in integer cents, possibly negative.
 * @throws Error when either price string is not a plain integer string or
 * exceeds the scaled price length limit.
 */
export function positionPnl(
    entryScaled: string,
    markScaled: string,
    sizeCents: bigint,
): bigint {
    return pnl_cents(parse_scaled(entryScaled), parse_scaled(markScaled), sizeCents);
}
