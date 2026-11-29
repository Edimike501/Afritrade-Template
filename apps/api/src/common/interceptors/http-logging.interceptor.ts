import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import type { Observable } from "rxjs";
import { tap } from "rxjs/operators";
import { REQUEST_ID_HEADER } from "../middleware/http-logger.middleware";
import { redactUrl, sanitizePayload, stringifyForLog } from "../utils/sanitize-payload.util";

const NO_REQUEST_ID = "no-request-id";

function hasEntries(value: unknown): boolean {
  return value !== null && typeof value === "object" && Object.keys(value).length > 0;
}

function elapsedMs(startTime: bigint): string {
  return (Number(process.hrtime.bigint() - startTime) / 1_000_000).toFixed(2);
}

/**
 * Handler-level diagnostic logger. Logs the resolved `Controller#handler`,
 * sanitised query/body on entry, and timing (or error) on exit without
 * dumping response payloads to the console.
 *
 * Debug-level logs are disabled in production. Handler errors are always
 * logged at warn level.
 */
@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("Router");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const rawRequestId = req.headers?.[REQUEST_ID_HEADER];
    const requestId = (Array.isArray(rawRequestId) ? rawRequestId[0] : rawRequestId) || NO_REQUEST_ID;
    const shortId = requestId === NO_REQUEST_ID ? NO_REQUEST_ID : requestId.slice(0, 8);
    const endpointTag = `${context.getClass().name}#${context.getHandler().name}`;
    const method = req.method;
    const url = redactUrl(req.originalUrl ?? req.url ?? "");
    const prefix = `[${shortId}]`;
    const debugEnabled = this.isDebugEnabled();

    if (debugEnabled) {
      const sanitizedQuery = sanitizePayload(req.query);
      const sanitizedBody = method === "GET" ? undefined : sanitizePayload(req.body);
      this.logger.debug(
        `${prefix} --> ENTER ${method} ${url} [${endpointTag}]` +
          (hasEntries(sanitizedQuery) ? ` Query: ${stringifyForLog(sanitizedQuery)}` : "") +
          (hasEntries(sanitizedBody) ? ` Body: ${stringifyForLog(sanitizedBody)}` : ""),
      );
    }

    const startTime = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => {
          if (!debugEnabled) return;
          this.logger.debug(
            `${prefix} <-- EXIT ${method} ${url} [${endpointTag}] +${elapsedMs(startTime)}ms`,
          );
        },
        error: (error: unknown) => {
          let description: string;
          if (error instanceof Error) {
            const firstLine =
              error.message.split(/\r?\n/).find((line) => line.trim().length > 0)?.trim() ?? "";
            description = firstLine ? `${error.name}: ${firstLine}` : error.name;
          } else {
            description = `NonError: ${String(error)}`;
          }
          this.logger.warn(
            `${prefix} <-- ERROR ${method} ${url} [${endpointTag}] +${elapsedMs(startTime)}ms - ${description}`,
          );
        },
      }),
    );
  }

  /** Reads the app-wide log levels configured in `main.ts`. */
  protected isDebugEnabled(): boolean {
    return Logger.isLevelEnabled("debug");
  }
}
