import { ExecutionContext, Logger } from "@nestjs/common";
import { lastValueFrom, of, throwError } from "rxjs";
import { HttpLoggingInterceptor } from "./http-logging.interceptor";

describe("HttpLoggingInterceptor", () => {
  let interceptor: HttpLoggingInterceptor;
  let debugSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let levelSpy: jest.SpyInstance;

  beforeEach(() => {
    interceptor = new HttpLoggingInterceptor();
    debugSpy = jest.spyOn(Logger.prototype, "debug").mockImplementation(() => undefined);
    warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    levelSpy = jest.spyOn(Logger, "isLevelEnabled").mockReturnValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createMockContext = (
    options: {
      type?: string;
      method?: string;
      url?: string;
      body?: unknown;
      query?: unknown;
      headers?: Record<string, string | string[]>;
    } = {},
  ) => {
    const req = {
      method: options.method ?? "POST",
      originalUrl: options.url ?? "/api/v1/auth/login",
      body: options.body ?? {},
      query: options.query ?? {},
      headers: options.headers ?? { "x-request-id": "req-xyz" },
    };

    return {
      getType: () => options.type ?? "http",
      getClass: () => ({ name: "TestController" }),
      getHandler: () => ({ name: "testAction" }),
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
  };

  it("ignores non-http contexts", async () => {
    const result = await lastValueFrom(
      interceptor.intercept(createMockContext({ type: "rpc" }), { handle: () => of("rpc-data") }),
    );

    expect(result).toBe("rpc-data");
    expect(debugSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("logs sanitised ENTER and EXIT for successful requests without altering the response", async () => {
    const context = createMockContext({
      body: { email: "test@example.com", password: "my-password" },
      query: { search: "active" },
    });
    const response = { success: true, token: "jwt-token-123" };

    const result = await lastValueFrom(interceptor.intercept(context, { handle: () => of(response) }));

    expect(result).toBe(response);
    expect(result).toEqual({ success: true, token: "jwt-token-123" });
    expect(debugSpy).toHaveBeenCalledTimes(2);

    const enterLog = debugSpy.mock.calls[0][0] as string;
    expect(enterLog).toContain("[req-xyz] --> ENTER POST /api/v1/auth/login [TestController#testAction]");
    expect(enterLog).toContain('"password":"[REDACTED]"');
    expect(enterLog).toContain('"search":"active"');
    expect(enterLog).not.toContain("my-password");

    const exitLog = debugSpy.mock.calls[1][0] as string;
    expect(exitLog).toMatch(
      /^\[req-xyz\] <-- EXIT POST \/api\/v1\/auth\/login \[TestController#testAction\] \+\d+\.\d{2}ms$/,
    );
    expect(exitLog).not.toContain("Data:");
    expect(exitLog).not.toContain("jwt-token-123");
  });

  it("omits empty query/body and never logs a GET body", async () => {
    const context = createMockContext({ method: "GET", url: "/api/v1/orders", body: { stray: "x" } });

    await lastValueFrom(interceptor.intercept(context, { handle: () => of([]) }));

    expect(debugSpy.mock.calls[0][0]).toBe(
      "[req-xyz] --> ENTER GET /api/v1/orders [TestController#testAction]",
    );
  });

  it("falls back to a placeholder request id and uses the first array value", async () => {
    await lastValueFrom(
      interceptor.intercept(createMockContext({ headers: {} }), { handle: () => of(null) }),
    );
    expect(debugSpy.mock.calls[0][0]).toMatch(/^\[no-request-id\] --> ENTER/);

    debugSpy.mockClear();
    await lastValueFrom(
      interceptor.intercept(createMockContext({ headers: { "x-request-id": ["a", "b"] } }), {
        handle: () => of(null),
      }),
    );
    expect(debugSpy.mock.calls[0][0]).toMatch(/^\[a\] --> ENTER/);
  });

  it("does not serialize or log bigint response payloads on exit", async () => {
    const result = await lastValueFrom(
      interceptor.intercept(createMockContext(), {
        handle: () => of({ amountMinor: BigInt(500) }),
      }),
    );

    expect(result).toEqual({ amountMinor: BigInt(500) });
    expect(debugSpy.mock.calls[1][0]).not.toContain("Data:");
    expect(debugSpy.mock.calls[1][0]).not.toContain("500");
  });

  it("logs ENTER and a warning on ERROR (first line only), re-throwing the original error", async () => {
    const context = createMockContext({ method: "GET", url: "/api/v1/failing" });
    const error = new Error("\nDatabase connection failed\n  at line 42");

    await expect(
      lastValueFrom(interceptor.intercept(context, { handle: () => throwError(() => error) })),
    ).rejects.toBe(error);

    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const errorLog = warnSpy.mock.calls[0][0] as string;
    expect(errorLog).toContain("<-- ERROR GET /api/v1/failing [TestController#testAction]");
    expect(errorLog).toContain("Error: Database connection failed");
    expect(errorLog).not.toContain("at line 42");
  });

  it("describes non-Error throwables", async () => {
    await expect(
      lastValueFrom(
        interceptor.intercept(createMockContext(), { handle: () => throwError(() => "plain failure") }),
      ),
    ).rejects.toBe("plain failure");

    expect(warnSpy.mock.calls[0][0]).toContain("NonError: plain failure");
  });

  it("skips payload logging and sanitisation when debug is disabled, but still warns on errors", async () => {
    levelSpy.mockReturnValue(false);
    const context = createMockContext({ body: { password: "x" } });

    await lastValueFrom(interceptor.intercept(context, { handle: () => of({ ok: true }) }));
    expect(debugSpy).not.toHaveBeenCalled();

    await expect(
      lastValueFrom(interceptor.intercept(context, { handle: () => throwError(() => new Error("boom")) })),
    ).rejects.toThrow("boom");
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(levelSpy).toHaveBeenCalledWith("debug");
  });
});
