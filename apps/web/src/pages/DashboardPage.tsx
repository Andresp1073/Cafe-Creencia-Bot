import { useEffect, useState } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { AdminUser, OrderListRow, OrdersSummary, PaginationMeta } from "../lib/types";
import { ORDER_STATUSES, formatCop, formatDate, NOTIFICATION_TYPE_LABEL } from "../lib/format";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  Spinner,
  StatusBadge,
} from "../components/ui";
import { Icon, type IconName } from "../components/Icon";

const RECENT_ORDERS_LIMIT = 6;

const EMPTY_RECENT_META: PaginationMeta = {
  page: 1,
  limit: RECENT_ORDERS_LIMIT,
  total: 0,
  totalPages: 0,
};

const STAT_CARDS: Array<{
  key: keyof Pick<
    OrdersSummary,
    | "totalOrders"
    | "ordersToday"
    | "activeProducts"
    | "activeVariants"
    | "lowStockVariants"
    | "totalCustomers"
  >;
  label: string;
  icon: IconName;
  tone: string;
  hint: string;
}> = [
  {
    key: "totalOrders",
    label: "Pedidos totales",
    icon: "orders",
    tone: "bg-amber-50 text-amber-700",
    hint: "Todos los pedidos registrados",
  },
  {
    key: "ordersToday",
    label: "Pedidos de hoy",
    icon: "clock",
    tone: "bg-sky-50 text-sky-700",
    hint: "Recibidos en las ultimas 24 horas",
  },
  {
    key: "activeProducts",
    label: "Productos activos",
    icon: "products",
    tone: "bg-orange-50 text-orange-700",
    hint: "Disponibles en el catalogo",
  },
  {
    key: "activeVariants",
    label: "Variantes activas",
    icon: "box",
    tone: "bg-emerald-50 text-emerald-700",
    hint: "Combinaciones publicables",
  },
  {
    key: "lowStockVariants",
    label: "Stock bajo",
    icon: "alert",
    tone: "bg-rose-50 text-rose-700",
    hint: "Variantes con 5 unidades o menos",
  },
  {
    key: "totalCustomers",
    label: "Clientes",
    icon: "customers",
    tone: "bg-violet-50 text-violet-700",
    hint: "Clientes registrados en el bot",
  },
];

export function DashboardPage({
  user,
  navigate,
}: {
  user: AdminUser;
  navigate: (path: string) => void;
}) {
  const [summary, setSummary] = useState<OrdersSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<OrderListRow[]>([]);
  const [recentMeta, setRecentMeta] = useState<PaginationMeta>(EMPTY_RECENT_META);
  const [recentPage, setRecentPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    Promise.all([
      api.orders.summary(),
      api.orders.list({ page: recentPage, limit: RECENT_ORDERS_LIMIT }),
    ])
      .then(([summaryData, ordersData]) => {
        if (!active) return;
        setSummary(summaryData);
        setRecentOrders(ordersData.data);
        setRecentMeta(ordersData.meta);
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
  }, [recentPage, reloadKey]);

  const firstName = user.name.split(" ")[0] || user.name;

  return (
    <div>
      <PageHeader
        title={`Hola, ${firstName}`}
        description="Este es el estado actual de Cafe Creencia."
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

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        </div>
      ) : null}

      {loading && !summary ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl bg-stone-200/70" />
          ))}
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {STAT_CARDS.map((card) => (
              <Card key={card.key} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-stone-500">{card.label}</p>
                    <p className="mt-2 text-3xl font-semibold tracking-tight text-stone-900">
                      {summary[card.key]}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-400">{card.hint}</p>
                  </div>
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                  >
                    <Icon name={card.icon} className="h-5 w-5" />
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <Card className="overflow-hidden">
              <div className="border-b border-stone-200 px-5 py-4">
                <h2 className="font-semibold text-stone-900">Pedidos por estado</h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Haz clic para ver los pedidos de cada estado.
                </p>
              </div>
              <div className="divide-y divide-stone-100">
                {ORDER_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => navigate(`/orders?status=${status}`)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-stone-50"
                  >
                    <StatusBadge status={status} />
                    <span className="text-sm font-semibold text-stone-700">
                      {summary.ordersByStatus[status] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
              {summary.lowStockVariants > 0 ? (
                <div className="border-t border-stone-200 bg-rose-50/60 p-4">
                  <div className="flex items-start gap-3">
                    <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-rose-800">
                        {summary.lowStockVariants} variante
                        {summary.lowStockVariants === 1 ? "" : "s"} con stock bajo
                      </p>
                      <p className="mt-0.5 text-xs text-rose-700/80">
                        Revisa el inventario para evitar pedidos sin existencias.
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="mt-3"
                        onClick={() => navigate("/inventory")}
                      >
                        Ver inventario
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-stone-900">Pedidos recientes</h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Ultimos pedidos recibidos por el bot.
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate("/orders")}>
                  Ver todos
                  <Icon name="chevronRight" className="h-4 w-4" />
                </Button>
              </div>

              {recentOrders.length === 0 ? (
                <EmptyState
                  title="Aun no hay pedidos"
                  description="Cuando un cliente haga un pedido por Telegram aparecera aqui."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                      <tr>
                        <th className="px-5 py-3 font-medium">Pedido</th>
                        <th className="px-5 py-3 font-medium">Cliente</th>
                        <th className="px-5 py-3 font-medium">Total</th>
                        <th className="px-5 py-3 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {recentOrders.map((order) => (
                        <tr
                          key={order.id}
                          className="cursor-pointer transition hover:bg-stone-50"
                          onClick={() => navigate(`/orders?order=${order.id}`)}
                        >
                          <td className="px-5 py-3">
                            <p className="font-medium text-stone-800">{order.orderNumber}</p>
                            <p className="text-xs text-stone-500">{formatDate(order.placedAt)}</p>
                          </td>
                          <td className="px-5 py-3">
                            <p className="text-stone-700">
                              {order.deliveryName ?? order.customer?.name ?? "Sin nombre"}
                            </p>
                            <p className="text-xs text-stone-500">
                              {order._count?.items ?? 0} producto
                              {order._count?.items === 1 ? "" : "s"}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 font-medium text-stone-800">
                            {formatCop(order.totalCents)}
                          </td>
                          <td className="px-5 py-3">
                            <StatusBadge status={order.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <Pagination meta={recentMeta} onChange={(nextPage) => setRecentPage(nextPage)} />
            </Card>
          </div>
        </>
      ) : null}

      {loading && summary ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-stone-500">
          <Spinner className="h-4 w-4" />
          Actualizando datos...
        </div>
      ) : null}

      <p className="mt-6 text-xs text-stone-400">
        Los cambios de estado y las notificaciones enviadas al cliente se registran como{" "}
        {NOTIFICATION_TYPE_LABEL.ORDER_STATUS_CHANGED?.toLowerCase() ?? "cambio de estado"}.
      </p>
    </div>
  );
}
