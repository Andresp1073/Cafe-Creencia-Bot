import type { OrderStatus } from "@cafe-creencia/database";

export type OrderEventType = "order.created" | "order.updated";

export interface OrderEvent {
  type: OrderEventType;
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  at: string;
}

type OrderEventListener = (event: OrderEvent) => void;

const listeners = new Set<OrderEventListener>();

export const orderEvents = {
  subscribe(listener: OrderEventListener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  publish(event: Omit<OrderEvent, "at">) {
    const payload: OrderEvent = { ...event, at: new Date().toISOString() };
    for (const listener of listeners) {
      try {
        listener(payload);
      } catch {
        listeners.delete(listener);
      }
    }
  },
};
