import type { ZodType, ZodTypeDef } from "zod";

import { apiErrorSchema } from "./schemas.js";

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  baseUrl: string;
  timeoutMs: number;
  serviceSecret?: string;
  fetchImpl?: FetchLike;
}

export interface HttpClient {
  get<T>(
    path: string,
    schema: ZodType<T, ZodTypeDef, unknown>,
    query?: Record<string, string | number | undefined>,
  ): Promise<T>;
  post<T>(path: string, body: unknown, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
  delete<T>(path: string, schema: ZodType<T, ZodTypeDef, unknown>, body?: unknown): Promise<T>;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: unknown;

  constructor(message: string, code: string, status?: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const isTimeoutError = (error: unknown): boolean =>
  error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

const buildUrl = (
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | undefined>,
): URL => {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${normalizedBase}${normalizedPath}`);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  return url;
};

export const createHttpClient = ({
  baseUrl,
  timeoutMs,
  serviceSecret,
  fetchImpl = fetch,
}: HttpClientOptions): HttpClient => {
  const request = async <T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    schema: ZodType<T, ZodTypeDef, unknown>,
    query?: Record<string, string | number | undefined>,
    body?: unknown,
  ): Promise<T> => {
    const url = buildUrl(baseUrl, path, query);
    const headers: Record<string, string> = { accept: "application/json" };

    if (serviceSecret) {
      headers["x-bot-service-secret"] = serviceSecret;
    }

    if (body !== undefined) {
      headers["content-type"] = "application/json";
    }

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (isTimeoutError(error)) {
        throw new ApiError("La API no respondio a tiempo", "TIMEOUT");
      }

      throw new ApiError("No se pudo conectar con la API", "NETWORK_ERROR");
    }

    let parsedBody: unknown;
    try {
      parsedBody = await response.json();
    } catch {
      throw new ApiError(
        "La API devolvio una respuesta que no es JSON valido",
        "INVALID_RESPONSE",
        response.status,
      );
    }

    if (!response.ok) {
      const parsedError = apiErrorSchema.safeParse(parsedBody);
      if (parsedError.success) {
        throw new ApiError(
          parsedError.data.error.message,
          parsedError.data.error.code,
          response.status,
          parsedError.data.error.details,
        );
      }

      throw new ApiError("La API respondio con un error", "HTTP_ERROR", response.status);
    }

    const parsed = schema.safeParse(parsedBody);
    if (!parsed.success) {
      throw new ApiError(
        "La API devolvio datos con un formato inesperado",
        "INVALID_RESPONSE",
        response.status,
        parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      );
    }

    return parsed.data;
  };

  const client: HttpClient = {
    get<T>(
      path: string,
      schema: ZodType<T, ZodTypeDef, unknown>,
      query?: Record<string, string | number | undefined>,
    ) {
      return request<T>("GET", path, schema, query);
    },
    post<T>(path: string, body: unknown, schema: ZodType<T, ZodTypeDef, unknown>) {
      return request<T>("POST", path, schema, undefined, body);
    },
    delete<T>(path: string, schema: ZodType<T, ZodTypeDef, unknown>, body?: unknown) {
      return request<T>("DELETE", path, schema, undefined, body);
    },
  };

  return client;
};
