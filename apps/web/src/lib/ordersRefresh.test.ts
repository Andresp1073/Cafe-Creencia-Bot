import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { requestSilentOrdersRefresh } from "./ordersRefresh.js";

describe("requestSilentOrdersRefresh", () => {
  it("marca la recarga como silenciosa e incrementa la clave de recarga", () => {
    let silent = false;
    let key = 0;

    requestSilentOrdersRefresh({
      markSilent: () => {
        silent = true;
      },
      bumpReloadKey: (update) => {
        key = update(key);
      },
    });

    assert.equal(silent, true);
    assert.equal(key, 1);
  });

  it("incrementa la clave de forma monotona en cada apertura o reconexion", () => {
    let silent = false;
    let key = 0;
    const controls = {
      markSilent: () => {
        silent = true;
      },
      bumpReloadKey: (update: (value: number) => number) => {
        key = update(key);
      },
    };

    requestSilentOrdersRefresh(controls);
    requestSilentOrdersRefresh(controls);
    requestSilentOrdersRefresh(controls);

    assert.equal(silent, true);
    assert.equal(key, 3);
  });

  it("conserva el estado silencioso para no mostrar indicadores de carga", () => {
    let silent = false;
    let key = 0;
    const controls = {
      markSilent: () => {
        silent = true;
      },
      bumpReloadKey: (update: (value: number) => number) => {
        key = update(key);
      },
    };

    requestSilentOrdersRefresh(controls);
    silent = false;
    requestSilentOrdersRefresh(controls);

    assert.equal(silent, true);
    assert.equal(key, 2);
  });
});
