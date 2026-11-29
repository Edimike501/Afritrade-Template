import { Injectable, Logger, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { redactUrl } from "../utils/sanitize-payload.util";

export const REQUEST_ID_HEADER = "x-request-id";
const CORRELATION_ID_HEADER = "x-correlation-id";

/**
 * Client-supplied IDs are only trusted if they look like an ID. Anything else
 * (overlong values, whitespace, control characters) is replaced, which keeps
 * log lines injection-proof and bounded.
 */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function resolveRequestId(req: Request): string {
  const candidate =
    firstHeaderValue(req.headers[REQUEST_ID_HEADER]) ??
    firstHeaderValue(req.headers[CORRELATION_ID_HEADER]);
  return candidate && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
}

function formatUserAgent(ua: string | undefined): string {
  if (!ua) return "unknown";
  const match =
    ua.match(/(Edg|OPR|Chrome|Firefox|curl|PostmanRuntime|insomnia)\/([\d.]+)/i) ??
    ua.match(/(Safari)\/([\d.]+)/i);
  if (match) {
    return `${match[1]}/${match[2].split(".")[0]}`;
  }
  return ua.length > 32 ? `${ua.slice(0, 32)}…` : ua;
}

/**
 * HTTP boundary access logger. Runs before guards, so requests rejected by
 * auth/roles/throttling (401/403/429) and unmatched routes (404) are still logged.
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger("HTTP");

  use(req: Request, res: Response, next: NextFunction): void {
    const startTime = process.hrtime.bigint();

    const requestId = resolveRequestId(req);
    req.headers[REQUEST_ID_HEADER] = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const shortId = requestId.slice(0, 8);
    const method = req.method;
    const url = redactUrl(req.originalUrl);
    const clientIp = (req.ip || req.socket?.remoteAddress || "").replace(/^::ffff:/, "") || "unknown";
    const userAgent = formatUserAgent(req.get("user-agent"));

    let logged = false;
    const writeAccessLog = (aborted: boolean): void => {
      if (logged) return;
      logged = true;

      const durationMs = (Number(process.hrtime.bigint() - startTime) / 1_000_000).toFixed(2);
      const statusCode = res.statusCode;
      const contentLength = res.get("content-length") || "0";
      const status = aborted ? `ABORTED(${statusCode})` : String(statusCode);
      const message = `[${shortId}] ${method} ${url} ${status} +${durationMs}ms (${contentLength}b, ${clientIp}, ${userAgent})`;

      if (statusCode >= 500) {
        this.logger.error(message);
      } else if (statusCode >= 400 || aborted) {
        this.logger.warn(message);
      } else {
        this.logger.log(message);
      }
    };

    res.once("finish", () => writeAccessLog(false));
    // `close` without `finish` means the client disconnected before the response completed.
    res.once("close", () => {
      if (!res.writableFinished) writeAccessLog(true);
    });

    next();
  }
}
