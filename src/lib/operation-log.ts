import type { NextRequest } from "next/server";
import type { Role } from "./types/auth";

export type OperationLogLevel = "info" | "warn";
export type OperationResult = "SUCCESS" | "FAILURE" | "DENIED";

export type OperationAction =
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_FAILURE"
  | "AUTH_ACCOUNT_LOCKED"
  | "AUTH_LOGOUT"
  | "AUTH_PASSWORD_CHANGE"
  | "AUTH_UNAUTHORIZED"
  | "AUTH_FORBIDDEN"
  | "AUTH_LOCKED_ACCESS"
  | "ADMIN_EMPLOYEE_CREATE"
  | "ADMIN_EMPLOYEE_UPDATE"
  | "ADMIN_EMPLOYEE_DELETE"
  | "ADMIN_USER_PASSWORD_CHANGE"
  | "ADMIN_USER_UNLOCK"
  | "ADMIN_SETTING_MAX_FAILED_ATTEMPTS_UPDATE"
  | "ADMIN_MASTER_CREATE"
  | "ADMIN_MASTER_UPDATE"
  | "ADMIN_MASTER_DELETE"
  | "EMPLOYEE_PROFILE_UPDATE"
  | "MESSAGE_SEND";

export interface OperationActor {
  id?: string | null;
  loginId?: string | null;
  role?: Role | null;
}

export interface OperationLogParams {
  action: OperationAction;
  result: OperationResult;
  status: number;
  level?: OperationLogLevel;
  actor?: OperationActor | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface OperationLogEntry {
  timestamp: string;
  level: OperationLogLevel;
  logType: "operation";
  action: OperationAction;
  result: OperationResult;
  actorId: string | null;
  actorLoginId: string | null;
  actorRole: Role | null;
  targetType: string | null;
  targetId: string | null;
  method: string;
  path: string;
  status: number;
  ip: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|secret|token|jwt|cookie|authorization|set-cookie)/i;
const JWT_VALUE_PATTERN = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;
const BEARER_VALUE_PATTERN = /\bBearer\s+\S+/i;
const MAX_SANITIZE_DEPTH = 5;

function sanitizeString(value: string): string {
  if (JWT_VALUE_PATTERN.test(value) || BEARER_VALUE_PATTERN.test(value)) {
    return "[REDACTED]";
  }
  return value;
}

function sanitizeNullableString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  return sanitizeString(trimmed);
}

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    return sanitizeString(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (depth >= MAX_SANITIZE_DEPTH) {
    return "[TRUNCATED]";
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return "[CIRCULAR]";
    }
    seen.add(value);
    return value.map((item) => sanitizeValue(item, depth + 1, seen));
  }
  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[CIRCULAR]";
    }
    seen.add(value);
    const sanitized: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      if (entryValue === undefined) {
        continue;
      }
      sanitized[key] = sanitizeValue(entryValue, depth + 1, seen);
    }
    return sanitized;
  }
  return String(value);
}

function sanitizeMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }
  const result = sanitizeValue(metadata, 0, new WeakSet<object>());
  if (typeof result === "object" && result !== null && !Array.isArray(result)) {
    return result as Record<string, unknown>;
  }
  return {};
}

export function extractClientIp(request: Pick<NextRequest, "headers">): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor
      .split(",")
      .map((part) => part.trim())
      .find((part) => part.length > 0);
    if (firstIp) {
      return sanitizeNullableString(firstIp);
    }
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return sanitizeNullableString(realIp);
  }

  return null;
}

function extractRequestPath(request: NextRequest | Request): string {
  if ("nextUrl" in request && request.nextUrl?.pathname) {
    return request.nextUrl.pathname;
  }
  try {
    return new URL(request.url).pathname;
  } catch {
    return "";
  }
}

function defaultLogLevel(result: OperationResult): OperationLogLevel {
  return result === "SUCCESS" ? "info" : "warn";
}

/**
 * 仕様書 6.3 に準拠した操作ログ（監査ログ）を標準出力へ 1行 JSON 形式で出力します。
 * 機密情報は自動で除外・マスクされ、出力時の例外は呼び出し元へ伝播させません（Fail-Open）。
 */
export function logOperation(request: NextRequest | Request, params: OperationLogParams): void {
  try {
    const entry: OperationLogEntry = {
      timestamp: new Date().toISOString(),
      level: params.level ?? defaultLogLevel(params.result),
      logType: "operation",
      action: params.action,
      result: params.result,
      actorId: sanitizeNullableString(params.actor?.id),
      actorLoginId: sanitizeNullableString(params.actor?.loginId),
      actorRole: params.actor?.role === "ADMIN" || params.actor?.role === "EMPLOYEE"
        ? params.actor.role
        : null,
      targetType: sanitizeNullableString(params.targetType),
      targetId: sanitizeNullableString(params.targetId),
      method: request.method || "UNKNOWN",
      path: extractRequestPath(request),
      status: params.status,
      ip: extractClientIp(request),
      userAgent: sanitizeNullableString(request.headers.get("user-agent")),
      metadata: sanitizeMetadata(params.metadata),
    };

    const line = `${JSON.stringify(entry)}\n`;
    if (typeof process !== "undefined" && typeof process.stdout?.write === "function") {
      process.stdout.write(line);
    } else {
      console.log(line.trimEnd());
    }
  } catch {
    // Fail-Open: ログ出力失敗で本来の業務処理を中断させない
  }
}
