import { Logger } from "@nestjs/common";
import { EventEmitter } from "node:events";
import type { Request, Response } from "express";
import { HttpLoggerMiddleware } from "./http-logger.middleware";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("HttpLoggerMiddleware", () => {
  let middleware: HttpLoggerMiddleware;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    middleware = new HttpLoggerMiddleware();
    logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createMockReqRes = (
    options: {
      method?: string;
      url?: string;
      statusCode?: number;
      headers?: Record<string, string | string[]>;
      ip?: string;
      responseHeaders?: Record<string, string>;
    } = {},
  ) => {
    const headers = { ...(options.headers ?? {}) };
    const req = {
      method: options.method ?? "GET",
      originalUrl: options.url ?? "/api/v1/test",
      headers,
      ip: options.ip ?? "127.0.0.1",
      socket: {},
      get: jest.fn((name: string) => headers[name.toLowerCase()]),
    } as unknown as Request;

    const resHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(options.responseHeaders ?? {})) {
      resHeaders[key.toLowerCase()] = value;
    }
    const emitter = new EventEmitter();
    const setHeaderMock = jest.fn((key: string, value: string) => {
      resHeaders[key.toLowerCase()] = value;
    });
    const res = Object.assign(emitter, {
      statusCode: options.statusCode ?? 200,
      writableFinished: false,
      setHeader: setHeaderMock,
      get: jest.fn((name: string) => resHeaders[name.toLowerCase()]),
    }) as unknown as Response & { writableFinished: boolean };

    const finish = () => {
      res.writableFinished = true;
      emitter.emit("finish");
      emitter.emit("close");
    };

    return { req, res, emitter, setHeaderMock, finish };
  };

  it("generates a UUID request id when none is provided and calls next", () => {
    const { req, res, setHeaderMock } = createMockReqRes();
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.headers["x-request-id"]).toMatch(UUID_PATTERN);
    expect(setHeaderMock).toHaveBeenCalledWith("x-request-id", req.headers["x-request-id"]);
  });

  it("reuses an incoming x-request-id", () => {
    const { req, res, setHeaderMock } = createMockReqRes({
      headers: { "x-request-id": "custom-request-id-123" },
    });

    middleware.use(req, res, jest.fn());

    expect(req.headers["x-request-id"]).toBe("custom-request-id-123");
    expect(setHeaderMock).toHaveBeenCalledWith("x-request-id", "custom-request-id-123");
  });

  it("falls back to x-correlation-id and takes the first value of array headers", () => {
    const { req, res } = createMockReqRes({
      headers: { "x-correlation-id": ["corr-1", "corr-2"] },
    });

    middleware.use(req, res, jest.fn());

    expect(req.headers["x-request-id"]).toBe("corr-1");
  });

  it("replaces unsafe or oversized client request ids", () => {
    const injected = createMockReqRes({ headers: { "x-request-id": "evil id\nFAKE LOG LINE" } });
    middleware.use(injected.req, injected.res, jest.fn());
    expect(injected.req.headers["x-request-id"]).toMatch(UUID_PATTERN);

    const oversized = createMockReqRes({ headers: { "x-request-id": "a".repeat(129) } });
    middleware.use(oversized.req, oversized.res, jest.fn());
    expect(oversized.req.headers["x-request-id"]).toMatch(UUID_PATTERN);
  });

  it("logs at info level for 2xx responses with full access-log fields", () => {
    const { req, res, finish } = createMockReqRes({
      headers: {
        "x-request-id": "req-1234-5678",
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
      },
      ip: "::ffff:10.0.0.7",
      responseHeaders: { "content-length": "42" },
    });
    middleware.use(req, res, jest.fn());

    finish();

    expect(logSpy).toHaveBeenCalledTimes(1);
    const message = logSpy.mock.calls[0][0] as string;
    expect(message).toMatch(
      /^\[req-1234\] GET \/api\/v1\/test 200 \+\d+\.\d{2}ms \(42b, 10\.0\.0\.7, Chrome\/157\)$/,
    );
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("defaults missing content-length, IP and user agent", () => {
    const { req, res, finish } = createMockReqRes({ ip: "" });
    middleware.use(req, res, jest.fn());

    finish();

    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/\(0b, unknown, unknown\)$/));
  });

  it("logs at warn level for 4xx responses (e.g. guard rejections)", () => {
    const { req, res, finish } = createMockReqRes({ statusCode: 401 });
    middleware.use(req, res, jest.fn());

    finish();

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/api\/v1\/test 401/));
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("logs at error level for 5xx responses", () => {
    const { req, res, finish } = createMockReqRes({ statusCode: 500 });
    middleware.use(req, res, jest.fn());

    finish();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/api\/v1\/test 500/));
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("redacts sensitive query parameters in the logged URL", () => {
    const { req, res, finish } = createMockReqRes({ url: "/api/v1/test?token=abc&page=1" });
    middleware.use(req, res, jest.fn());

    finish();

    const message = logSpy.mock.calls[0][0] as string;
    expect(message).toContain("/api/v1/test?token=[REDACTED]&page=1");
    expect(message).not.toContain("abc");
  });

  it("logs a client abort once at warn level", () => {
    const { req, res, emitter } = createMockReqRes();
    middleware.use(req, res, jest.fn());

    emitter.emit("close");
    emitter.emit("close");

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/api\/v1\/test ABORTED\(200\)/));
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("logs exactly once when both finish and close fire", () => {
    const { req, res, finish } = createMockReqRes();
    middleware.use(req, res, jest.fn());

    finish();

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
