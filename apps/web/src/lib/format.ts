import type { AdminStatusTarget, DeliveryMethod, OrderStatus, StockMovementType } from "./types";

export const formatCop = (cents: number) =>
  `$ ${Math.round(cents / 100).toLocaleString("es-CO")} COP`;

export const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const centsToCopInput = (cents: number) => String(Number((cents / 100).toFixed(2)));

export const parseCopToCents = (value: string): number | null => {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!normalized) return null;
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
};

export interface StatusMeta {
  label: string;
  className: string;
  dotClassName: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, StatusMeta> = {
  PENDING: {
    label: "Recibido",
    className: "bg-amber-50 text-amber-700 ring-amber-600/20",
    dotClassName: "bg-amber-500",
  },
  CONFIRMED: {
    label: "Confirmado",
    className: "bg-sky-50 text-sky-700 ring-sky-600/20",
    dotClassName: "bg-sky-500",
  },
  PROCESSING: {
    label: "En proceso",
    className: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    dotClassName: "bg-indigo-500",
  },
  READY: {
    label: "Listo",
    className: "bg-violet-50 text-violet-700 ring-violet-600/20",
    dotClassName: "bg-violet-500",
  },
  OUT_FOR_DELIVERY: {
    label: "En camino",
    className: "bg-cyan-50 text-cyan-700 ring-cyan-600/20",
    dotClassName: "bg-cyan-500",
  },
  DELIVERED: {
    label: "Entregado",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dotClassName: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rechazado",
    className: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dotClassName: "bg-rose-500",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "bg-stone-100 text-stone-600 ring-stone-500/20",
    dotClassName: "bg-stone-400",
  },
};

export const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "REJECTED",
  "CANCELLED",
];

export const DELIVERY_METHOD_LABEL: Record<DeliveryMethod, string> = {
  PICKUP: "Recogida en tienda",
  DELIVERY: "Entrega a domicilio",
};

export const STOCK_MOVEMENT_TYPE_META: Record<StockMovementType, StatusMeta> = {
  INITIAL: {
    label: "Stock inicial",
    className: "bg-sky-50 text-sky-700 ring-sky-600/20",
    dotClassName: "bg-sky-500",
  },
  RESTOCK: {
    label: "Entrada",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dotClassName: "bg-emerald-500",
  },
  ADJUSTMENT: {
    label: "Ajuste",
    className: "bg-amber-50 text-amber-700 ring-amber-600/20",
    dotClassName: "bg-amber-500",
  },
  ORDER: {
    label: "Consumo por pedido",
    className: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dotClassName: "bg-rose-500",
  },
  ORDER_CANCEL: {
    label: "Restauracion por cancelacion",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dotClassName: "bg-emerald-500",
  },
};

export const formatStockDelta = (quantity: number) => {
  if (quantity > 0) return `+${quantity}`;
  return String(quantity);
};

export const NOTIFICATION_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  PROCESSING: "En proceso",
  SENT: "Enviada",
  FAILED: "Fallida",
};

export const NOTIFICATION_TYPE_LABEL: Record<string, string> = {
  ORDER_CREATED: "Pedido creado",
  ORDER_STATUS_CHANGED: "Cambio de estado",
};

export interface StatusAction {
  status: AdminStatusTarget;
  label: string;
  description: string;
  tone: "primary" | "success" | "danger" | "neutral";
  requiresReason?: boolean;
  reasonLabel?: string;
}

export const getOrderActions = (
  status: OrderStatus,
  deliveryMethod: DeliveryMethod,
): StatusAction[] => {
  if (status === "PENDING") {
    return [
      {
        status: "CONFIRMED",
        label: "Confirmar pedido",
        description:
          deliveryMethod === "PICKUP"
            ? "Avisa al cliente que su pedido ya esta listo para recoger."
            : "Avisa al cliente que su pedido fue aceptado.",
        tone: "primary",
      },
      {
        status: "REJECTED",
        label: "Rechazar pedido",
        description: "El cliente recibira el aviso de rechazo.",
        tone: "danger",
        requiresReason: true,
        reasonLabel: "Motivo del rechazo (opcional)",
      },
      {
        status: "CANCELLED",
        label: "Cancelar pedido",
        description: "Cancela el pedido manualmente.",
        tone: "neutral",
        requiresReason: true,
        reasonLabel: "Motivo de la cancelacion (opcional)",
      },
    ];
  }

  if (status === "CONFIRMED") {
    if (deliveryMethod === "PICKUP") {
      return [
        {
          status: "READY",
          label: "Marcar listo",
          description: "El cliente puede pasar a recogerlo.",
          tone: "success",
        },
        {
          status: "CANCELLED",
          label: "Cancelar pedido",
          description: "Cancela el pedido manualmente.",
          tone: "danger",
          requiresReason: true,
          reasonLabel: "Motivo de la cancelacion (opcional)",
        },
      ];
    }

    return [
      {
        status: "OUT_FOR_DELIVERY",
        label: "En camino",
        description: "El pedido salio para entrega a domicilio.",
        tone: "success",
      },
      {
        status: "CANCELLED",
        label: "Cancelar pedido",
        description: "Cancela el pedido manualmente.",
        tone: "danger",
        requiresReason: true,
        reasonLabel: "Motivo de la cancelacion (opcional)",
      },
    ];
  }

  if (status === "READY" && deliveryMethod === "PICKUP") {
    return [
      {
        status: "DELIVERED",
        label: "Marcar entregado",
        description: "Confirma que el cliente recogio su pedido.",
        tone: "success",
      },
    ];
  }

  if (status === "OUT_FOR_DELIVERY" && deliveryMethod === "DELIVERY") {
    return [
      {
        status: "DELIVERED",
        label: "Marcar entregado",
        description: "Confirma que el pedido llego a su destino.",
        tone: "success",
      },
    ];
  }

  return [];
};
