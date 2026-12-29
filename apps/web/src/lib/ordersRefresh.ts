export interface OrdersRefreshControls {
  markSilent(): void;
  bumpReloadKey(update: (key: number) => number): void;
}

export const requestSilentOrdersRefresh = (controls: OrdersRefreshControls): void => {
  controls.markSilent();
  controls.bumpReloadKey((key) => key + 1);
};
