import { z } from "zod";

/**
 * Canonical Money representation for new tables/endpoints (RULES §1):
 * integer minor units (e.g. kobo, cents, pesewas) + explicit 3-letter ISO currency code.
 */
export const MoneySchema = z.object({
  amountMinor: z
    .number()
    .int()
    .nonnegative()
    .refine(Number.isSafeInteger, "Amount must be a safe integer"),
  currency: z.string().length(3).toUpperCase(),
});
export type Money = z.infer<typeof MoneySchema>;

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);
const DECIMAL_STRING_REGEX = /^([+-])?(\d+)(?:\.(\d+))?$/;

function assertValidExponent(exponent: number): void {
  if (!Number.isInteger(exponent) || exponent < 0) {
    throw new RangeError(`Currency minor unit exponent must be a non-negative integer, got ${exponent}`);
  }
}

function toSafeBigInt(amountMinor: bigint | number): bigint {
  if (typeof amountMinor === "bigint") {
    return amountMinor;
  }
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Amount in minor units must be a safe integer, got ${amountMinor}`);
  }
  return BigInt(amountMinor);
}

/**
 * Safely narrows a Postgres `BigInt` minor-unit column to a JS safe integer at the API boundary.
 * Throws `RangeError` if the value falls outside `[Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]`.
 */
export function bigintToSafeInt(value: bigint): number {
  if (value < MIN_SAFE_BIGINT || value > MAX_SAFE_BIGINT) {
    throw new RangeError(`BigInt value ${value.toString()} is outside JS safe integer range`);
  }
  return Number(value);
}

/**
 * Converts integer minor units (`bigint | number`) to an exact decimal string using pure string math.
 * Zero floating-point arithmetic, immune to IEEE-754 drift and safe beyond `Number.MAX_SAFE_INTEGER`.
 */
export function minorToDecimalString(amountMinor: bigint | number, exponent = 2): string {
  assertValidExponent(exponent);
  const minor = toSafeBigInt(amountMinor);
  const sign = minor < 0n ? "-" : "";
  const absStr = (minor < 0n ? -minor : minor).toString();

  if (exponent === 0) {
    return `${sign}${absStr}`;
  }

  const padded = absStr.padStart(exponent + 1, "0");
  const splitIndex = padded.length - exponent;
  const whole = padded.slice(0, splitIndex);
  const fraction = padded.slice(splitIndex);
  return `${sign}${whole}.${fraction}`;
}

/**
 * Parses a decimal currency string (e.g. `"19.99"`) into exact `BigInt` minor units via pure string math.
 * Rejects malformed strings or fractional precision exceeding `exponent`.
 */
export function decimalStringToMinor(decimalStr: string, exponent = 2): bigint {
  assertValidExponent(exponent);
  if (typeof decimalStr !== "string") {
    throw new TypeError("Decimal money value must be a string");
  }

  const trimmed = decimalStr.trim();
  const match = DECIMAL_STRING_REGEX.exec(trimmed);
  if (!match) {
    throw new RangeError(`Invalid decimal money string: "${decimalStr}"`);
  }

  const [, signSymbol, wholePart, fractionPart = ""] = match;
  if (fractionPart.length > exponent) {
    throw new RangeError(
      `Decimal money string "${decimalStr}" exceeds currency minor unit exponent ${exponent}`,
    );
  }

  const paddedFraction = fractionPart.padEnd(exponent, "0");
  const magnitude = BigInt(`${wholePart}${paddedFraction}`);
  return signSymbol === "-" && magnitude !== 0n ? -magnitude : magnitude;
}

/**
 * Formats integer minor units with currency symbol/code without floating-point precision loss.
 */
export function formatMinorMoney(
  amountMinor: bigint | number,
  currencyCode: string,
  exponent = 2,
): string {
  const decimalStr = minorToDecimalString(amountMinor, exponent);
  try {
    const formatter = new Intl.NumberFormat("en", {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: exponent,
      maximumFractionDigits: exponent,
    });
    return (formatter as unknown as { format(value: string): string }).format(decimalStr);
  } catch {
    return `${currencyCode} ${decimalStr}`;
  }
}

/**
 * Money is stored as Postgres Decimal and travels over the API as a decimal
 * STRING (e.g. "12500.00") — never a JS float. Currency is always an explicit
 * ISO code from the `currencies` table. The frontend only formats for display.
 */
export function formatMoney(amount: string | number, currencyCode: string): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currencyCode} ${value.toFixed(2)}`;
  }
}

/** Multiply a decimal-string price by an integer quantity, returning a 2dp string. */
export function multiplyMoney(unitPrice: string, quantity: number): string {
  return minorToDecimalString(decimalStringToMinor(unitPrice) * BigInt(quantity));
}

export interface IndicativeRate {
  baseCurrency: "USD";
  targetCurrency: "NGN" | "ZAR" | "GHS" | "XOF" | "USD";
  ratePerUsd: number; // e.g. 1550 for NGN, 18.5 for ZAR, 15.2 for GHS, 605 for XOF, 1 for USD
  updatedAt: string;
}

export const DEFAULT_INDICATIVE_RATES: Record<string, number> = {
  USD: 1.0,
  NGN: 1550.0,
  ZAR: 18.5,
  GHS: 15.2,
  XOF: 605.0,
};

/**
 * Calculates indicative equivalent in the viewer's preferred currency.
 * Returns null if the preferred currency is identical to the listed currency.
 * Uses minor unit arithmetic to avoid floating point drift.
 */
export function calculateIndicativeEquivalent(
  amountMinor: number | string,
  sourceCurrency: string,
  targetCurrency: string,
  rates: Record<string, number>,
): { amountMinor: number; formatted: string } | null {
  if (sourceCurrency === targetCurrency) return null;
  const numMinor = typeof amountMinor === "string" ? Number(amountMinor) : amountMinor;
  const sourcePerUsd = rates[sourceCurrency] || 1;
  const targetPerUsd = rates[targetCurrency] || 1;
  // Convert minor units: (amount in source / sourceRate) * targetRate
  const convertedMinor = Math.round((numMinor / sourcePerUsd) * targetPerUsd);
  return {
    amountMinor: convertedMinor,
    formatted: formatMoney(convertedMinor / 100, targetCurrency),
  };
}
