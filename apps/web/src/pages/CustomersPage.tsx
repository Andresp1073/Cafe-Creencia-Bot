import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { CustomerDetail, CustomerListRow, PaginationMeta } from "../lib/types";
import { DELIVERY_METHOD_LABEL, formatCop, formatDate } from "../lib/format";
import {
  ActiveBadge,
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
} from "../components/ui";
import { Icon } from "../components/Icon";

const PAGE_LIMIT = 10;

export function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerListRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.customers
      .list({
        page,
        limit: PAGE_LIMIT,
        q: appliedQuery.trim() || undefined,
        isActive: statusFilter === "all" ? undefined : statusFilter === "active",
      })
      .then((result) => {
        if (!active) return;
        setCustomers(result.data);
        setMeta(result.meta);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getApiErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, appliedQuery, statusFilter, reloadKey]);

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
    api.customers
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

  const hasFilters = Boolean(appliedQuery || statusFilter !== "all");

  const closeDetail = () => setSelectedId("");

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Consulta los clientes registrados desde Telegram, sus direcciones e historial."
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
          <Field label="Buscar" className="lg:col-span-6">
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nombre, telefono, correo o usuario de Telegram"
                className={cx(inputClass, "pl-9")}
              />
            </div>
          </Field>
          <Field label="Estado" className="lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as "all" | "active" | "inactive");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">Todos</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </select>
          </Field>
          <div className="flex items-end gap-2 lg:col-span-3">
            <Button type="submit" className="flex-1">
              Filtrar
            </Button>
            {hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setAppliedQuery("");
                  setStatusFilter("all");
                  setPage(1);
                }}
              >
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
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <p className="text-sm text-stone-500">
            {meta.total} cliente{meta.total === 1 ? "" : "s"}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && customers.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : customers.length === 0 ? (
          <EmptyState
            title="No hay clientes"
            description={
              hasFilters
                ? "No se encontraron clientes con estos filtros."
                : "Los clientes se registran automaticamente cuando usan el bot de Telegram."
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Cliente</th>
                  <th className="px-5 py-3 font-medium">Contacto</th>
                  <th className="px-5 py-3 text-center font-medium">Pedidos</th>
                  <th className="px-5 py-3 text-center font-medium">Direcciones</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 font-medium">Registro</th>
                  <th className="px-5 py-3 text-right font-medium">Accion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {customers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="cursor-pointer transition hover:bg-stone-50"
                    onClick={() => setSelectedId(customer.id)}
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-stone-800">{customer.name}</p>
                      <p className="text-xs text-stone-500">
                        {customer.telegramUsername
                          ? `@${customer.telegramUsername}`
                          : "Sin usuario visible"}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-stone-700">{customer.phone || "Sin telefono"}</p>
                      <p className="text-xs text-stone-500">{customer.email || "Sin correo"}</p>
                    </td>
                    <td className="px-5 py-3 text-center text-stone-700">
                      {customer._count?.orders ?? 0}
                    </td>
                    <td className="px-5 py-3 text-center text-stone-700">
                      {customer._count?.addresses ?? 0}
                    </td>
                    <td className="px-5 py-3">
                      <ActiveBadge active={customer.isActive} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-stone-500">
                      {formatDate(customer.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(customer.id);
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

      <Modal
        open={Boolean(selectedId)}
        title={detail ? detail.name : "Detalle del cliente"}
        description={detail ? `Registrado el ${formatDate(detail.createdAt)}` : undefined}
        onClose={closeDetail}
        size="lg"
        footer={
          <Button variant="secondary" onClick={closeDetail}>
            Cerrar
          </Button>
        }
      >
        {detailLoading && !detail ? (
          <div className="flex items-center justify-center gap-3 py-14 text-sm text-stone-500">
            <Spinner className="h-5 w-5 text-amber-600" />
            Cargando cliente...
          </div>
        ) : detailError ? (
          <ErrorBanner message={detailError} onRetry={() => setDetailReloadKey((key) => key + 1)} />
        ) : detail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <ActiveBadge active={detail.isActive} />
              {detail.telegramUsername ? (
                <span className="text-xs text-stone-500">@{detail.telegramUsername}</span>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Contacto
                </p>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <DetailRow label="Telefono" value={detail.phone || "—"} />
                  <DetailRow label="Correo" value={detail.email || "—"} />
                  <DetailRow
                    label="Usuario Telegram"
                    value={detail.telegramUsername ? `@${detail.telegramUsername}` : "—"}
                  />
                  <DetailRow label="ID Telegram" value={detail.telegramId || "—"} />
                </dl>
              </div>
              <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Actividad
                </p>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <DetailRow label="Ultimo acceso" value={formatDate(detail.lastAccessAt)} />
                  <DetailRow
                    label="Consentimiento"
                    value={formatDate(detail.dataConsentAcceptedAt)}
                  />
                  <DetailRow
                    label="Pedidos"
                    value={String(detail._count?.orders ?? detail.orders.length)}
                  />
                  <DetailRow label="Direcciones" value={String(detail.addresses.length)} />
                </dl>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-stone-800">Direcciones guardadas</h3>
              {detail.addresses.length === 0 ? (
                <p className="rounded-xl border border-dashed border-stone-300 px-4 py-4 text-sm text-stone-500">
                  Este cliente aun no tiene direcciones guardadas.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detail.addresses.map((address) => (
                    <li
                      key={address.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-stone-800">{address.address}</p>
                        <p className="text-xs text-stone-500">
                          {address.city}
                          {address.label ? ` · ${address.label}` : ""}
                        </p>
                      </div>
                      {address.isDefault ? (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Principal
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-stone-800">Pedidos recientes</h3>
              {detail.orders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-stone-300 px-4 py-4 text-sm text-stone-500">
                  Este cliente aun no ha realizado pedidos.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-stone-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Pedido</th>
                        <th className="px-4 py-2.5 font-medium">Entrega</th>
                        <th className="px-4 py-2.5 font-medium">Total</th>
                        <th className="px-4 py-2.5 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {detail.orders.map((order) => (
                        <tr key={order.id}>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-stone-800">{order.orderNumber}</p>
                            <p className="text-xs text-stone-500">{formatDate(order.placedAt)}</p>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-stone-600">
                            {DELIVERY_METHOD_LABEL[order.deliveryMethod]}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-stone-800">
                            {formatCop(order.totalCents)}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={order.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right font-medium text-stone-800">{value}</dd>
    </div>
  );
}
