import {
  CIRCULAR,
  MAX_DEPTH_MARKER,
  MAX_LOGGED_STRING_LENGTH,
  MAX_SANITIZE_DEPTH,
  REDACTED,
  isSensitiveKey,
  redactUrl,
  sanitizePayload,
  stringifyForLog,
} from "./sanitize-payload.util";

describe("sanitizePayload", () => {
  it("returns primitives and null/undefined as-is", () => {
    expect(sanitizePayload(null)).toBeNull();
    expect(sanitizePayload(undefined)).toBeUndefined();
    expect(sanitizePayload("hello")).toBe("hello");
    expect(sanitizePayload(42)).toBe(42);
    expect(sanitizePayload(true)).toBe(true);
  });

  it("redacts sensitive keys case-insensitively, including nested ones", () => {
    const payload = {
      email: "user@example.com",
      password: "super-secret-password",
      apiKey: "xyz-123",
      credit_card: "4111-2222-3333-4444",
      token: "jwt-access-token",
      refreshToken: "opaque",
      Authorization: "Bearer abc",
      nested: {
        SECRET: "internal-secret",
        normalField: "ok",
      },
    };

    const sanitized = sanitizePayload(payload) as any;

    expect(sanitized.email).toBe("user@example.com");
    expect(sanitized.password).toBe(REDACTED);
    expect(sanitized.apiKey).toBe(REDACTED);
    expect(sanitized.credit_card).toBe(REDACTED);
    expect(sanitized.token).toBe(REDACTED);
    expect(sanitized.refreshToken).toBe(REDACTED);
    expect(sanitized.Authorization).toBe(REDACTED);
    expect(sanitized.nested.SECRET).toBe(REDACTED);
    expect(sanitized.nested.normalField).toBe("ok");
  });

  it("redacts KYB identifiers, signed URLs and file blobs (RULES §3)", () => {
    const sanitized = sanitizePayload({
      registrationNumber: "RC-123456",
      taxId: "TIN-987",
      national_id: "A1234",
      signedUrl: "https://r2.example/doc?X-Amz-Signature=abc",
      fileBase64: "aGVsbG8=",
      documentType: "CAC_CERTIFICATE",
    }) as any;

    expect(sanitized.registrationNumber).toBe(REDACTED);
    expect(sanitized.taxId).toBe(REDACTED);
    expect(sanitized.national_id).toBe(REDACTED);
    expect(sanitized.signedUrl).toBe(REDACTED);
    expect(sanitized.fileBase64).toBe(REDACTED);
    expect(sanitized.documentType).toBe("CAC_CERTIFICATE");
  });

  it("matches short words like `pin` only as whole key words", () => {
    expect(isSensitiveKey("pin")).toBe(true);
    expect(isSensitiveKey("userPin")).toBe(true);
    expect(isSensitiveKey("pin_code")).toBe(true);
    expect(isSensitiveKey("shippingAddress")).toBe(false);
    expect(isSensitiveKey("spinner")).toBe(false);
    expect(isSensitiveKey("opinion")).toBe(false);
  });

  it("handles arrays of objects", () => {
    const sanitized = sanitizePayload([
      { name: "Alice", password: "123" },
      { name: "Bob", token: "abc" },
    ]) as any[];

    expect(sanitized[0].name).toBe("Alice");
    expect(sanitized[0].password).toBe(REDACTED);
    expect(sanitized[1].name).toBe("Bob");
    expect(sanitized[1].token).toBe(REDACTED);
  });

  it("handles circular references without infinite recursion", () => {
    const circular: any = { name: "cycle" };
    circular.self = circular;
    circular.list = [circular];

    const sanitized = sanitizePayload(circular) as any;

    expect(sanitized.name).toBe("cycle");
    expect(sanitized.self).toBe(CIRCULAR);
    expect(sanitized.list[0]).toBe(CIRCULAR);
  });

  it("keeps shared (non-circular) references intact", () => {
    const shared = { currency: "NGN" };
    const sanitized = sanitizePayload({ a: shared, b: shared }) as any;

    expect(sanitized.a).toEqual({ currency: "NGN" });
    expect(sanitized.b).toEqual({ currency: "NGN" });
  });

  it("does not mutate the input", () => {
    const payload = { password: "keep-me", nested: { token: "keep-me-too" } };
    sanitizePayload(payload);
    expect(payload).toEqual({ password: "keep-me", nested: { token: "keep-me-too" } });
  });

  it("converts bigint, Date, binary, Map, Set and Error values to log-safe forms", () => {
    const sanitized = sanitizePayload({
      amountMinor: BigInt("123456789012345678"),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      invalidDate: new Date("nope"),
      buffer: Buffer.from("abcd"),
      map: new Map([["password", "x"], ["ok", "y"]]),
      set: new Set(["a"]),
      failure: new Error("boom"),
      callback: () => undefined,
    }) as any;

    expect(sanitized.amountMinor).toBe("123456789012345678");
    expect(sanitized.createdAt).toBe("2026-01-01T00:00:00.000Z");
    expect(sanitized.invalidDate).toBe("Invalid Date");
    expect(sanitized.buffer).toBe("[Binary 4 bytes]");
    expect(sanitized.map).toEqual({ password: REDACTED, ok: "y" });
    expect(sanitized.set).toEqual(["a"]);
    expect(sanitized.failure).toEqual({ name: "Error", message: "boom" });
    expect(sanitized.callback).toBe("[Function]");
    expect(() => JSON.stringify(sanitized)).not.toThrow();
  });

  it("truncates long strings", () => {
    const long = "x".repeat(MAX_LOGGED_STRING_LENGTH + 10);
    const sanitized = sanitizePayload({ note: long }) as any;

    expect(sanitized.note.startsWith("x".repeat(MAX_LOGGED_STRING_LENGTH))).toBe(true);
    expect(sanitized.note).toContain("[truncated 10 chars]");
  });

  it("caps nesting depth", () => {
    let deep: any = { leaf: true };
    for (let i = 0; i < MAX_SANITIZE_DEPTH + 2; i++) deep = { child: deep };

    let cursor = sanitizePayload(deep) as any;
    for (let i = 0; i < MAX_SANITIZE_DEPTH; i++) cursor = cursor.child;

    expect(cursor).toBe(MAX_DEPTH_MARKER);
  });
});

describe("stringifyForLog", () => {
  it("serialises values as JSON", () => {
    expect(stringifyForLog({ a: 1 })).toBe('{"a":1}');
    expect(stringifyForLog(undefined)).toBe("undefined");
  });

  it("never throws on unserialisable input", () => {
    expect(stringifyForLog({ n: BigInt(1) })).toBe("[Unserializable]");
  });

  it("caps output length", () => {
    const output = stringifyForLog("y".repeat(100), 20);
    expect(output).toContain("[truncated");
    expect(output.startsWith(`"${"y".repeat(19)}`)).toBe(true);
  });
});

describe("redactUrl", () => {
  it("leaves URLs without a query untouched", () => {
    expect(redactUrl("/api/v1/orders/123")).toBe("/api/v1/orders/123");
  });

  it("redacts sensitive query values and keeps the rest", () => {
    expect(redactUrl("/api/v1/x?token=abc&page=2&api_key=k&flag")).toBe(
      `/api/v1/x?token=${REDACTED}&page=2&api_key=${REDACTED}&flag`,
    );
  });

  it("tolerates malformed percent-encoding in keys", () => {
    expect(redactUrl("/x?%E0%A4%A=1")).toBe("/x?%E0%A4%A=1");
  });
});
