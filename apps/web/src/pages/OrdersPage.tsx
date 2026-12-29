import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, api, getApiErrorMessage, subscribeToOrderEvents } from "../lib/api";
import { requestSilentOrdersRefresh } from "../lib/ordersRefresh";
import type { Notify, OrderDetail, OrderListRow, OrderStatus, PaginationMeta } from "../lib/types";
import {
  DELIVERY_METHOD_LABEL,
  NOTIFICATION_STATUS_LABEL,
  NOTIFICATION_TYPE_LABEL,
  ORDER_STATUSES,
  ORDER_STATUS_META,
  formatCop,
  formatDate,
  getOrderActions,
  type StatusAction,
} from "../lib/format";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  Pagination,
  Spinner,
  StatusBadge,
  cx,
  inputClass,
  selectClass,
  textareaClass,
} from "../components/ui";
import { Icon } from "../components/Icon";

const PAGE_LIMIT = 10;

const normalizeStatus = (value: string | undefined): OrderStatus | "" =>
  ORDER_STATUSES.includes(value as OrderStatus) ? (value as OrderStatus) : "";

const emptyMeta: PaginationMeta = { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 0 };

interface OrdersPageProps {
  notify: Notify;
  initialStatus?: string;
  initialOrderId?: string;
}

export function OrdersPage({ notify, initialStatus, initialOrderId }: OrdersPageProps) {
  const [orders, setOrders] = useState<OrderListRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(emptyMeta);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | "">(() => normalizeStatus(initialStatus));
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [liveReloadKey, setLiveReloadKey] = useState(0);
  const silentRefreshRef = useRef(false);

  const [selectedId, setSelectedId] = useState(initialOrderId ?? "");
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  const [pendingAction, setPendingAction] = useState<StatusAction | null>(null);
  const [reason, setReason] = useState("");
  const [updating, setUpdating] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    setStatus(normalizeStatus(initialStatus));
    setPage(1);
  }, [initialStatus]);

  useEffect(() => {
    if (initialOrderId) {
      setSelectedId(initialOrderId);
    }
  }, [initialOrderId]);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const silent = silentRefreshRef.current;
    silentRefreshRef.current = false;

    const loadOrders = async (showLoading: boolean) => {
      if (inFlight) return;
      inFlight = true;

      if (showLoading) {
        setLoading(true);
        setError("");
      }

      try {
        const result = await api.orders.list({
          page,
          limit: PAGE_LIMIT,
          status: status || undefined,
          q: appliedQuery.trim() || undefined,
          from: dateFrom || undefined,
          to: dateTo || undefined,
        });

        if (!active) return;
        setOrders(result.data);
        setMeta(result.meta);
        setError("");
      } catch (caught) {
        if (!active) return;
        setError(getApiErrorMessage(caught));
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    };

    void loadOrders(!silent);

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void loadOrders(false);
      }
    };

    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [page, status, appliedQuery, dateFrom, dateTo, reloadKey, liveReloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    const baseRetryMs = 3_000;
    const maxRetryMs = 60_000;
    let retryTimer: number | undefined;
    let attempt = 0;

    const requestSilentRefresh = () =>
      requestSilentOrdersRefresh({
        markSilent: () => {
          silentRefreshRef.current = true;
        },
        bumpReloadKey: setLiveReloadKey,
      });

    const connect = async () => {
      let retryAfterMs: number | undefined;
      try {
        await subscribeToOrderEvents(
          (event) => {
            if (event.type === "order.created" || event.type === "order.updated") {
              requestSilentRefresh();
            }
          },
          controller.signal,
          () => {
            attempt = 0;
            requestSilentRefresh();
          },
        );
      } catch (caught) {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError) {
          retryAfterMs = caught.retryAfterMs;
          if (caught.status === 401) return;
        }
      }

      if (!controller.signal.aborted) {
        const backoffMs = Math.min(maxRetryMs, baseRetryMs * 2 ** attempt);
        attempt += 1;
        const delayMs = retryAfterMs !== undefined ? Math.max(backoffMs, retryAfterMs) : backoffMs;
        retryTimer = window.setTimeout(() => void connect(), delayMs);
      }
    };

    void connect();

    return () => {
      controller.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    setPendingAction(null);
    setReason("");
    setActionError("");
    api.orders
      .get(selectedId)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((caught) => {
        if (!active) return;
        setDetail(null);
        setDetailError(getApiErrorMessage(caught));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, detailReloadKey]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setAppliedQuery(query);
  };

  const clearFilters = () => {
    setQuery("");
    setAppliedQuery("");
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const changeStatus = (value: string) => {
    setStatus(normalizeStatus(value));
    setPage(1);
  };

  const closeDetail = () => {
    if (updating) return;
    setSelectedId("");
    setPendingAction(null);
    setReason("");
    setActionError("");
  };

  const startAction = (action: StatusAction) => {
    setPendingAction(action);
    setReason("");
    setActionError("");
  };

  const confirmAction = async () => {
    if (!detail || !pendingAction) return;
    setUpdating(true);
    setActionError("");
    try {
      const result = await api.orders.updateStatus(
        detail.id,
        pendingAction.status,
        pendingAction.requiresReason ? reason : undefined,
      );
      setDetail(result.data);
      setPendingAction(null);
      setReason("");
      notify(
        result.meta.changed
          ? `Pedido actualizado a "${ORDER_STATUS_META[pendingAction.status].label}".`
          : "El pedido ya tenía ese estado.",
      );
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setActionError(getApiErrorMessage(caught));
    } finally {
      setUpdating(false);
    }
  };

  const actions = detail ? getOrderActions(detail.status, detail.deliveryMethod) : [];
  const hasFilters = Boolean(appliedQuery || status || dateFrom || dateTo);

  return (
    <div>
      <PageHeader
        title="Pedidos"
        description="Revisa los pedidos recibidos por el bot y actualiza su estado."
        actions={
          <Button
            variant="secondary"
            onClick={() => setReloadKey((key) => key + 1)}
            loading={loading}
          >
            <Icon name="refresh" className="h-4 w-4" />
            Actualizar
          </Button>
        }
      />

      <Card className="mb-5">
        <form
          onSubmit={handleSearch}
          className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12"
        >
          <Field label="Buscar" className="lg:col-span-4">
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Numero, cliente o telefono"
                className={cx(inputClass, "pl-9")}
              />
            </div>
          </Field>
          <Field label="Estado" className="lg:col-span-2">
            <select
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
              className={selectClass}
            >
              <option value="">Todos</option>
              {ORDER_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {ORDER_STATUS_META[item].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Desde" className="lg:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
          </Field>
          <Field label="Hasta" className="lg:col-span-2">
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
          </Field>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
            <Button type="submit" className="flex-1">
              Filtrar
            </Button>
            {hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Limpiar
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {error ? (
        <div className="mb-5">
          <ErrorBanner message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-3">
          <p className="text-sm text-stone-500">
            {meta.total} pedido{meta.total === 1 ? "" : "s"}
            {hasFilters ? " con los filtros aplicados" : ""}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && orders.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            title="No hay pedidos para mostrar"
            description={
              hasFilters
                ? "Prueba cambiando o limpiando los filtros de busqueda."
                : "Cuando un cliente realice un pedido por Telegram aparecera aqui."
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Pedido</th>
                  <th className="px-5 py-3 font-medium">Cliente</th>
                  <th className="px-5 py-3 font-medium">Entrega</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 text-right font-medium">Accion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer transition hover:bg-stone-50"
                    onClick={() => setSelectedId(order.id)}
                  >
                    <td className="whitespace-nowrap px-5 py-3">
                      <p className="font-medium text-stone-800">{order.orderNumber}</p>
                      <p className="text-xs text-stone-500">{formatDate(order.placedAt)}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-stone-800">
                        {order.deliveryName ?? order.customer?.name ?? "Sin nombre"}
                      </p>
                      <p className="text-xs text-stone-500">
                        {order.deliveryPhone ?? order.customer?.phone ?? "Sin telefono"}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-stone-700">
                        {DELIVERY_METHOD_LABEL[order.deliveryMethod]}
                      </p>
                      {order.deliveryMethod === "DELIVERY" && order.deliveryCity ? (
                        <p className="text-xs text-stone-500">{order.deliveryCity}</p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <p className="font-medium text-stone-800">{formatCop(order.totalCents)}</p>
                      <p className="text-xs text-stone-500">
                        {order._count?.items ?? 0} producto{order._count?.items === 1 ? "" : "s"}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(order.id);
                        }}
                      >
                        <Icon name="eye" className="h-4 w-4" />
                        Ver
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination meta={meta} onChange={(nextPage) => setPage(nextPage)} />
      </Card>

      <OrderDetailModal
        open={Boolean(selectedId)}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        actions={actions}
        pendingAction={pendingAction}
        reason={reason}
        actionError={actionError}
        updating={updating}
        onClose={closeDetail}
        onRetry={() => setDetailReloadKey((key) => key + 1)}
        onStartAction={startAction}
        onCancelAction={() => {
          if (updating) return;
          setPendingAction(null);
          setReason("");
          setActionError("");
        }}
        onReasonChange={setReason}
        onConfirm={() => void confirmAction()}
      />
    </div>
  );
}

function OrderDetailModal({
  open,
  detail,
  loading,
  error,
  actions,
  pendingAction,
  reason,
  actionError,
  updating,
  onClose,
  onRetry,
  onStartAction,
  onCancelAction,
  onReasonChange,
  onConfirm,
}: {
  open: boolean;
  detail: OrderDetail | null;
  loading: boolean;
  error: string;
  actions: StatusAction[];
  pendingAction: StatusAction | null;
  reason: string;
  actionError: string;
  updating: boolean;
  onClose: () => void;
  onRetry: () => void;
  onStartAction: (action: StatusAction) => void;
  onCancelAction: () => void;
  onReasonChange: (value: string) => void;
  onConfirm: () => void;
}) {
  const footer = detail ? (
    pendingAction ? (
      <div className="w-full space-y-3">
        <div>
          <p className="text-sm font-semibold text-stone-900">{pendingAction.label}</p>
          <p className="mt-0.5 text-xs text-stone-500">{pendingAction.description}</p>
        </div>
        {pendingAction.requiresReason ? (
          <Field label={pendingAction.reasonLabel ?? "Motivo (opcional)"}>
            <textarea
              value={reason}
              onChange={(event) => onReasonChange(event.target.value)}
              maxLength={300}
              rows={2}
              placeholder="Describe brevemente el motivo"
              className={textareaClass}
            />
          </Field>
        ) : null}
        {actionError ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {actionError}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancelAction} disabled={updating}>
            Volver
          </Button>
          <Button
            variant={
              pendingAction.tone === "danger"
                ? "danger"
                : pendingAction.tone === "success"
                  ? "success"
                  : "primary"
            }
            onClick={onConfirm}
            loading={updating}
          >
            {pendingAction.label}
          </Button>
        </div>
      </div>
    ) : (
      <>
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
        {actions.length > 0 ? (
          actions.map((action) => (
            <Button
              key={action.status}
              variant={
                action.tone === "danger"
                  ? "danger"
                  : action.tone === "success"
                    ? "success"
                    : action.tone === "primary"
                      ? "primary"
                      : "secondary"
              }
              onClick={() => onStartAction(action)}
            >
              {action.label}
            </Button>
          ))
        ) : (
          <span className="text-xs text-stone-500">
            Este pedido ya no tiene cambios disponibles.
          </span>
        )}
      </>
    )
  ) : undefined;

  return (
    <Modal
      open={open}
      title={detail ? `Pedido ${detail.orderNumber}` : "Detalle del pedido"}
      description={detail ? `Recibido el ${formatDate(detail.placedAt)}` : undefined}
      onClose={onClose}
      footer={footer}
      size="xl"
    >
      {loading && !detail ? (
        <div className="flex items-center justify-center gap-3 py-14 text-sm text-stone-500">
          <Spinner className="h-5 w-5 text-amber-600" />
          Cargando detalle...
        </div>
      ) : error ? (
        <ErrorBanner message={error} onRetry={onRetry} />
      ) : detail ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={detail.status} />
            <span className="text-xs text-stone-500">
              {DELIVERY_METHOD_LABEL[detail.deliveryMethod]}
            </span>
            {detail.statusUpdatedByName ? (
              <span className="text-xs text-stone-400">
                Actualizado por {detail.statusUpdatedByName}
              </span>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Cliente
              </p>
              <p className="mt-2 font-medium text-stone-900">
                {detail.customer?.name ?? detail.deliveryName ?? "Sin nombre"}
              </p>
              <p className="text-sm text-stone-600">
                {detail.deliveryPhone ?? detail.customer?.phone ?? "Sin telefono"}
              </p>
              {detail.customer?.email ? (
                <p className="text-sm text-stone-600">{detail.customer.email}</p>
              ) : null}
              {detail.customer?.telegramUsername ? (
                <p className="text-sm text-stone-500">@{detail.customer.telegramUsername}</p>
              ) : null}
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Entrega
              </p>
              <p className="mt-2 text-sm text-stone-700">
                {DELIVERY_METHOD_LABEL[detail.deliveryMethod]}
              </p>
              {detail.deliveryMethod === "DELIVERY" ? (
                <>
                  <p className="text-sm text-stone-600">
                    {detail.deliveryAddress ?? "Sin direccion"}
                  </p>
                  {detail.deliveryCity ? (
                    <p className="text-sm text-stone-600">{detail.deliveryCity}</p>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-stone-600">El cliente recoge su pedido en tienda.</p>
              )}
              {detail.deliveryNotes ? (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Nota: {detail.deliveryNotes}
                </p>
              ) : null}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Producto</th>
                  <th className="px-4 py-2.5 text-center font-medium">Cant.</th>
                  <th className="px-4 py-2.5 text-right font-medium">Precio</th>
                  <th className="px-4 py-2.5 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(detail.items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-800">{item.productName}</p>
                      <p className="text-xs text-stone-500">
                        {item.flavorName} · {item.presentationName}
                        {item.sku ? ` · ${item.sku}` : ""}
                      </p>
                      {item.notes ? (
                        <p className="mt-1 text-xs text-stone-500">Nota: {item.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-center text-stone-700">{item.quantity}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-stone-600">
                      {formatCop(item.unitPriceCents)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-stone-800">
                      {formatCop(item.lineTotalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="text-sm text-stone-600">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Pago</p>
              <p className="mt-1">
                {detail.paymentMethodLabel ?? detail.paymentMethodCode ?? "No especificado"}
              </p>
            </div>
            <div className="w-full max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatCop(detail.subtotalCents)}</span>
              </div>
              {detail.discountCents > 0 ? (
                <div className="flex justify-between text-stone-600">
                  <span>Descuento</span>
                  <span>-{formatCop(detail.discountCents)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-stone-600">
                <span>Envio</span>
                <span>{formatCop(detail.deliveryFeeCents)}</span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-900">
                <span>Total</span>
                <span>{formatCop(detail.totalCents)}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-stone-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Historial
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                <TimelineRow label="Pedido recibido" date={detail.placedAt} />
                {detail.confirmedAt ? (
                  <TimelineRow label="Confirmado" date={detail.confirmedAt} />
                ) : null}
                {detail.readyAt ? <TimelineRow label="Listo" date={detail.readyAt} /> : null}
                {detail.outForDeliveryAt ? (
                  <TimelineRow label="En camino" date={detail.outForDeliveryAt} />
                ) : null}
                {detail.deliveredAt ? (
                  <TimelineRow label="Entregado" date={detail.deliveredAt} />
                ) : null}
                {detail.rejectedAt ? (
                  <TimelineRow label="Rechazado" date={detail.rejectedAt} />
                ) : null}
                {detail.cancelledAt ? (
                  <TimelineRow
                    label={`Cancelado${detail.cancelledBy === "CUSTOMER" ? " por cliente" : " por admin"}`}
                    date={detail.cancelledAt}
                  />
                ) : null}
              </ul>
              {detail.cancelReason ? (
                <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
                  Motivo: {detail.cancelReason}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-stone-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Notificaciones
              </p>
              {(detail.notifications ?? []).length === 0 ? (
                <p className="mt-3 text-sm text-stone-500">Sin notificaciones registradas.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {(detail.notifications ?? []).map((notification) => (
                    <li
                      key={notification.id}
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-700">
                          {NOTIFICATION_TYPE_LABEL[notification.type] ?? notification.type}
                        </p>
                        <p className="text-xs text-stone-500">
                          {notification.recipientTelegramId
                            ? `Telegram ${notification.recipientTelegramId}`
                            : "Sin destinatario"}
                          {" · "}
                          {formatDate(notification.sentAt ?? notification.createdAt)}
                        </p>
                        {notification.errorMessage ? (
                          <p className="mt-1 text-xs text-rose-600">{notification.errorMessage}</p>
                        ) : null}
                      </div>
                      <span
                        className={cx(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                          notification.status === "SENT"
                            ? "bg-emerald-50 text-emerald-700"
                            : notification.status === "FAILED"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700",
                        )}
                      >
                        {NOTIFICATION_STATUS_LABEL[notification.status] ?? notification.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function TimelineRow({ label, date }: { label: string; date: string | null }) {
  if (!date) return null;
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="text-stone-700">{label}</span>
      <span className="text-xs text-stone-500">{formatDate(date)}</span>
    </li>
  );
}
