import type {
  AdminStatusTarget,
  AdminUser,
  ApiEnvelope,
  AuthSession,
  ChangePasswordResult,
  CustomerDetail,
  CustomerListRow,
  Flavor,
  OrderDetail,
  OrderListRow,
  OrdersSummary,
  OrderStatus,
  PageParams,
  Paginated,
  Presentation,
  ProductSummary,
  StockMovement,
  StockMovementResult,
  StockMovementType,
  Variant,
} from "./types";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000")
  .trim()
  .replace(/\/+$/, "");

let csrfToken: string | null = null;

const setCsrfToken = (token: string) => {
  csrfToken = token;
};

const clearCsrfToken = () => {
  csrfToken = null;
};

const parseRetryAfterMs = (value: string | null): number | undefined => {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? seconds * 1000 : undefined;
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return undefined;
  return Math.max(0, timestamp - Date.now());
};

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;
  retryAfterMs?: number;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: unknown,
    retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterMs = retryAfterMs;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  suppressUnauthorized?: boolean;
}

const buildQuery = (params: Record<string, string | number | boolean | undefined> = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.auth !== false && method !== "GET" && csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      "No se pudo conectar con la API. Verifica que este disponible.",
      0,
      "NETWORK_ERROR",
    );
  }

  let body: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const payload = body as {
      error?: { code?: string; message?: string; details?: unknown };
    } | null;
    const message = payload?.error?.message ?? `La API respondio con error ${response.status}`;
    const code = payload?.error?.code ?? "API_ERROR";

    if (response.status === 401 && options.auth !== false) {
      clearCsrfToken();
      if (!options.suppressUnauthorized) {
        window.dispatchEvent(new Event("cc:unauthorized"));
      }
    }

    throw new ApiError(
      message,
      response.status,
      code,
      payload?.error?.details,
      parseRetryAfterMs(response.headers.get("Retry-After")),
    );
  }

  return body as T;
}

export interface OrderStreamEvent {
  type: "order.created" | "order.updated";
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  at: string;
}

export async function subscribeToOrderEvents(
  onEvent: (event: OrderStreamEvent) => void,
  signal: AbortSignal,
  onOpen?: () => void,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api/v1/admin/orders/stream`, {
      headers: {
        Accept: "text/event-stream",
      },
      credentials: "include",
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiError(
      "No se pudo conectar con la API. Verifica que este disponible.",
      0,
      "NETWORK_ERROR",
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearCsrfToken();
      window.dispatchEvent(new Event("cc:unauthorized"));
    }
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      payload?.error?.message ?? `La API respondio con error ${response.status}`,
      response.status,
      payload?.error?.code ?? "API_ERROR",
      undefined,
      parseRetryAfterMs(response.headers.get("Retry-After")),
    );
  }

  if (!response.body) {
    throw new ApiError("La API no envio eventos de pedidos.", 0, "STREAM_ERROR");
  }

  onOpen?.();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.match(/\r?\n\r?\n/);
      while (boundary?.index !== undefined) {
        const block = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data) {
          onEvent(JSON.parse(data) as OrderStreamEvent);
        }
        boundary = buffer.match(/\r?\n\r?\n/);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export interface ListProductsParams extends PageParams {
  q?: string;
  isActive?: boolean;
}

export interface ProductInput {
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface FlavorInput {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

export interface PresentationInput {
  name: string;
  weightGrams: number;
  isActive?: boolean;
}

export interface VariantInput {
  productId: string;
  flavorId: string;
  presentationId: string;
  sku?: string | null;
  priceCents: number;
  stock?: number | null;
  isAvailable?: boolean;
  isActive?: boolean;
}

export interface VariantListParams extends PageParams {
  productId?: string;
  flavorId?: string;
  isActive?: boolean;
  isAvailable?: boolean;
}

export interface OrderListParams extends PageParams {
  status?: OrderStatus;
  q?: string;
  customerId?: string;
  from?: string;
  to?: string;
}

export interface StockMovementListParams extends PageParams {
  variantId?: string;
  orderId?: string;
  type?: StockMovementType;
}

export type StockMovementInput =
  | { type: "RESTOCK"; variantId: string; quantity: number; reason?: string }
  | { type: "ADJUSTMENT"; variantId: string; newStock: number; reason: string };

export interface CustomerListParams extends PageParams {
  q?: string;
  isActive?: boolean;
}

export interface UpdateProfileInput {
  name: string;
  email: string;
  currentPassword?: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<ApiEnvelope<AuthSession>>("/api/v1/auth/login", {
        method: "POST",
        auth: false,
        body: { email, password },
      }).then((response) => {
        setCsrfToken(response.data.csrfToken);
        return response.data;
      }),
    logout: () =>
      request<ApiEnvelope<{ loggedOut: boolean }>>("/api/v1/auth/logout", {
        method: "POST",
        suppressUnauthorized: true,
      }).then((response) => {
        clearCsrfToken();
        return response.data;
      }),
    me: (options: { suppressUnauthorized?: boolean } = {}) =>
      request<ApiEnvelope<AuthSession>>("/api/v1/auth/me", {
        suppressUnauthorized: options.suppressUnauthorized,
      }).then((response) => {
        setCsrfToken(response.data.csrfToken);
        return response.data;
      }),
    updateProfile: (input: UpdateProfileInput) =>
      request<ApiEnvelope<AdminUser>>("/api/v1/auth/me", {
        method: "PATCH",
        body: input,
      }).then((response) => response.data),
    changePassword: (input: ChangePasswordInput) =>
      request<ApiEnvelope<ChangePasswordResult>>("/api/v1/auth/password", {
        method: "PATCH",
        body: input,
      }).then((response) => {
        setCsrfToken(response.data.csrfToken);
        return response.data;
      }),
  },
  orders: {
    list: (params: OrderListParams = {}) =>
      request<Paginated<OrderListRow>>(`/api/v1/admin/orders${buildQuery({ ...params })}`),
    summary: () =>
      request<ApiEnvelope<OrdersSummary>>("/api/v1/admin/orders/summary").then(
        (response) => response.data,
      ),
    get: (id: string) =>
      request<ApiEnvelope<OrderDetail>>(`/api/v1/admin/orders/${encodeURIComponent(id)}`).then(
        (response) => response.data,
      ),
    updateStatus: (id: string, status: AdminStatusTarget, reason?: string) =>
      request<{ data: OrderDetail; meta: { changed: boolean } }>(
        `/api/v1/admin/orders/${encodeURIComponent(id)}/status`,
        {
          method: "PATCH",
          body: { status, ...(reason?.trim() ? { reason: reason.trim() } : {}) },
        },
      ),
  },
  products: {
    list: (params: ListProductsParams = {}) =>
      request<Paginated<ProductSummary>>(`/api/v1/admin/products${buildQuery({ ...params })}`),
    create: (input: ProductInput) =>
      request<ApiEnvelope<ProductSummary>>("/api/v1/admin/products", {
        method: "POST",
        body: input,
      }).then((response) => response.data),
    update: (id: string, input: Partial<ProductInput>) =>
      request<ApiEnvelope<ProductSummary>>(`/api/v1/admin/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
      }).then((response) => response.data),
    setStatus: (id: string, isActive: boolean) =>
      request<ApiEnvelope<ProductSummary>>(
        `/api/v1/admin/products/${encodeURIComponent(id)}/status`,
        { method: "PATCH", body: { isActive } },
      ).then((response) => response.data),
  },
  flavors: {
    list: (params: ListProductsParams = {}) =>
      request<Paginated<Flavor>>(`/api/v1/admin/flavors${buildQuery({ ...params })}`),
    create: (input: FlavorInput) =>
      request<ApiEnvelope<Flavor>>("/api/v1/admin/flavors", {
        method: "POST",
        body: input,
      }).then((response) => response.data),
    update: (id: string, input: Partial<FlavorInput>) =>
      request<ApiEnvelope<Flavor>>(`/api/v1/admin/flavors/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
      }).then((response) => response.data),
  },
  presentations: {
    list: (params: PageParams & { isActive?: boolean } = {}) =>
      request<Paginated<Presentation>>(`/api/v1/admin/presentations${buildQuery({ ...params })}`),
    create: (input: PresentationInput) =>
      request<ApiEnvelope<Presentation>>("/api/v1/admin/presentations", {
        method: "POST",
        body: input,
      }).then((response) => response.data),
    update: (id: string, input: Partial<PresentationInput>) =>
      request<ApiEnvelope<Presentation>>(`/api/v1/admin/presentations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
      }).then((response) => response.data),
  },
  variants: {
    list: (params: VariantListParams = {}) =>
      request<Paginated<Variant>>(`/api/v1/admin/variants${buildQuery({ ...params })}`),
    create: (input: VariantInput) =>
      request<ApiEnvelope<Variant>>("/api/v1/admin/variants", {
        method: "POST",
        body: input,
      }).then((response) => response.data),
    update: (id: string, input: Partial<VariantInput>) =>
      request<ApiEnvelope<Variant>>(`/api/v1/admin/variants/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: input,
      }).then((response) => response.data),
  },
  inventory: {
    movements: {
      list: (params: StockMovementListParams = {}) =>
        request<Paginated<StockMovement>>(
          `/api/v1/admin/inventory/movements${buildQuery({ ...params })}`,
        ),
      create: (input: StockMovementInput) =>
        request<ApiEnvelope<StockMovementResult>>("/api/v1/admin/inventory/movements", {
          method: "POST",
          body: input,
        }).then((response) => response.data),
    },
  },
  customers: {
    list: (params: CustomerListParams = {}) =>
      request<Paginated<CustomerListRow>>(`/api/v1/admin/customers${buildQuery({ ...params })}`),
    get: (id: string) =>
      request<ApiEnvelope<CustomerDetail>>(
        `/api/v1/admin/customers/${encodeURIComponent(id)}`,
      ).then((response) => response.data),
  },
};

export const getApiErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Ocurrio un error inesperado.";
