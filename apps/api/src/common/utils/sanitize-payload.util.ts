/**
 * Log-safe payload sanitisation.
 *
 * Used by the HTTP logging layer (middleware + interceptor) so request/response
 * payloads can be written to logs without leaking credentials, tokens, KYB
 * identifiers or document blobs (RULES §3: no verification data or identifying
 * numbers in application logs).
 */

export const REDACTED = "[REDACTED]";
export const CIRCULAR = "[Circular]";
export const MAX_DEPTH_MARKER = "[MaxDepth]";

/** Strings longer than this are truncated before logging. */
export const MAX_LOGGED_STRING_LENGTH = 512;
/** Nesting deeper than this is replaced by `MAX_DEPTH_MARKER`. */
export const MAX_SANITIZE_DEPTH = 8;
/** Serialised log fragments longer than this are truncated. */
export const MAX_SERIALIZED_LENGTH = 4096;

/**
 * Matched as substrings against the key lower-cased with all separators removed
 * (`credit_card`, `creditCard`, `Credit-Card` → `creditcard`).
 */
const SENSITIVE_KEY_FRAGMENTS: readonly string[] = [
  "password",
  "passphrase",
  "secret",
  "token",
  "authorization",
  "cookie",
  "creditcard",
  "cardnumber",
  "cvv",
  "cvc",
  "apikey",
  "privatekey",
  // KYB / identity numbers (RULES §3)
  "nationalid",
  "taxid",
  "registrationnumber",
  // Signed object URLs grant access to private KYB documents.
  "signedurl",
  // Raw document / media uploads.
  "base64",
];

/**
 * Matched only as whole words of the key (camelCase / snake_case / kebab-case
 * split), so short fragments like `pin` don't redact `shippingAddress`.
 */
const SENSITIVE_KEY_WORDS: ReadonlySet<string> = new Set([
  "pin",
  "otp",
  "ssn",
  "nin",
  "bvn",
]);

function splitKeyWords(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

export function isSensitiveKey(key: string): boolean {
  const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (SENSITIVE_KEY_FRAGMENTS.some((fragment) => normalizedKey.includes(fragment))) {
    return true;
  }
  return splitKeyWords(key).some((word) => SENSITIVE_KEY_WORDS.has(word));
}

function truncateString(value: string): string {
  if (value.length <= MAX_LOGGED_STRING_LENGTH) return value;
  const omitted = value.length - MAX_LOGGED_STRING_LENGTH;
  return `${value.slice(0, MAX_LOGGED_STRING_LENGTH)}…[truncated ${omitted} chars]`;
}

function sanitizeValue(value: unknown, ancestors: WeakSet<object>, depth: number): unknown {
  if (value === null || value === undefined) return value;

  switch (typeof value) {
    case "string":
      return truncateString(value);
    case "bigint":
      // JSON.stringify throws on bigint; money columns are BigInt (RULES §1).
      return value.toString();
    case "function":
      return "[Function]";
    case "symbol":
      return value.toString();
    case "object":
      break;
    default:
      return value;
  }

  const objectValue = value as object;

  if (objectValue instanceof Date) {
    return Number.isNaN(objectValue.getTime()) ? "Invalid Date" : objectValue.toISOString();
  }
  if (ArrayBuffer.isView(objectValue) || objectValue instanceof ArrayBuffer) {
    return `[Binary ${(objectValue as ArrayBufferLike | ArrayBufferView).byteLength} bytes]`;
  }
  if (ancestors.has(objectValue)) return CIRCULAR;
  if (depth >= MAX_SANITIZE_DEPTH) return MAX_DEPTH_MARKER;

  ancestors.add(objectValue);
  try {
    if (Array.isArray(objectValue) || objectValue instanceof Set) {
      return [...objectValue].map((entry) => sanitizeValue(entry, ancestors, depth + 1));
    }
    if (objectValue instanceof Error) {
      return { name: objectValue.name, message: truncateString(objectValue.message) };
    }

    const entries =
      objectValue instanceof Map
        ? [...objectValue.entries()].map(([key, entry]) => [String(key), entry] as const)
        : Object.entries(objectValue as Record<string, unknown>);

    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of entries) {
      sanitized[key] = isSensitiveKey(key) ? REDACTED : sanitizeValue(entry, ancestors, depth + 1);
    }
    return sanitized;
  } finally {
    // Track ancestors only, so shared (non-circular) references are kept.
    ancestors.delete(objectValue);
  }
}

/**
 * Deeply sanitises a payload for logging: redacts sensitive keys, truncates
 * long strings, converts bigint/Date/binary values to log-safe forms, caps
 * depth, and guards against circular references. Never mutates the input.
 */
export function sanitizePayload(data: unknown): unknown {
  return sanitizeValue(data, new WeakSet<object>(), 0);
}

/**
 * JSON-serialises an already-sanitised value for a log line. Never throws, and
 * caps the output length so one large payload cannot flood the log.
 */
export function stringifyForLog(value: unknown, maxLength = MAX_SERIALIZED_LENGTH): string {
  let serialized: string;
  try {
    serialized = JSON.stringify(value) ?? String(value);
  } catch {
    return "[Unserializable]";
  }
  if (serialized.length <= maxLength) return serialized;
  return `${serialized.slice(0, maxLength)}…[truncated ${serialized.length - maxLength} chars]`;
}

/**
 * Redacts sensitive query-string values in a raw URL (e.g. `?token=...`) while
 * leaving the path and non-sensitive parameters untouched.
 */
export function redactUrl(url: string): string {
  const queryStart = url.indexOf("?");
  if (queryStart === -1) return url;

  const path = url.slice(0, queryStart);
  const query = url.slice(queryStart + 1);
  const redactedQuery = query
    .split("&")
    .map((pair) => {
      const separator = pair.indexOf("=");
      if (separator === -1) return pair;
      const rawKey = pair.slice(0, separator);
      let decodedKey = rawKey;
      try {
        decodedKey = decodeURIComponent(rawKey.replace(/\+/g, " "));
      } catch {
        // Malformed encoding: fall back to the raw key.
      }
      return isSensitiveKey(decodedKey) ? `${rawKey}=${REDACTED}` : pair;
    })
    .join("&");

  return `${path}?${redactedQuery}`;
}
