import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage, type StockMovementInput } from "../lib/api";
import type {
  Flavor,
  Notify,
  PaginationMeta,
  Presentation,
  ProductSummary,
  StockMovement,
  Variant,
} from "../lib/types";
import {
  STOCK_MOVEMENT_TYPE_META,
  centsToCopInput,
  formatCop,
  formatDate,
  formatStockDelta,
  parseCopToCents,
} from "../lib/format";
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
  cx,
  inputClass,
  selectClass,
  textareaClass,
} from "../components/ui";
import { Icon } from "../components/Icon";

const PAGE_LIMIT = 10;
const HISTORY_LIMIT = 10;

interface FilterState {
  productId: string;
  flavorId: string;
  availability: "all" | "available" | "unavailable";
  status: "all" | "active" | "inactive";
}

const INITIAL_FILTERS: FilterState = {
  productId: "",
  flavorId: "",
  availability: "all",
  status: "all",
};

export function VariantsPage({ notify }: { notify: Notify }) {
  const [variants, setVariants] = useState<Variant[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [togglingId, setTogglingId] = useState("");

  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [flavors, setFlavors] = useState<Flavor[]>([]);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [optionsReloadKey, setOptionsReloadKey] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Variant | null>(null);
  const [formProductId, setFormProductId] = useState("");
  const [formFlavorId, setFormFlavorId] = useState("");
  const [formPresentationId, setFormPresentationId] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [withoutStockControl, setWithoutStockControl] = useState(false);
  const [stock, setStock] = useState("0");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [stockVariant, setStockVariant] = useState<Variant | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementMeta, setMovementMeta] = useState<PaginationMeta>({
    page: 1,
    limit: HISTORY_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [movementPage, setMovementPage] = useState(1);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsError, setMovementsError] = useState("");
  const [movementsReloadKey, setMovementsReloadKey] = useState(0);
  const [movementType, setMovementType] = useState<"RESTOCK" | "ADJUSTMENT">("RESTOCK");
  const [movementQuantity, setMovementQuantity] = useState("");
  const [movementNewStock, setMovementNewStock] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [movementError, setMovementError] = useState("");
  const [savingMovement, setSavingMovement] = useState(false);

  const stockVariantId = stockVariant?.id;
  const currentStock = stockVariant?.stock ?? null;

  useEffect(() => {
    let active = true;
    setOptionsLoading(true);
    setOptionsError("");
    Promise.all([
      api.products.list({ page: 1, limit: 100 }),
      api.flavors.list({ page: 1, limit: 100 }),
      api.presentations.list({ page: 1, limit: 100 }),
    ])
      .then(([productsResult, flavorsResult, presentationsResult]) => {
        if (!active) return;
        setProducts(productsResult.data);
        setFlavors(flavorsResult.data);
        setPresentations(presentationsResult.data);
      })
      .catch((caught) => {
        if (!active) return;
        setOptionsError(getApiErrorMessage(caught));
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [optionsReloadKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.variants
      .list({
        page,
        limit: PAGE_LIMIT,
        productId: filters.productId || undefined,
        flavorId: filters.flavorId || undefined,
        isAvailable:
          filters.availability === "all" ? undefined : filters.availability === "available",
        isActive: filters.status === "all" ? undefined : filters.status === "active",
      })
      .then((result) => {
        if (!active) return;
        setVariants(result.data);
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
  }, [page, filters, reloadKey]);

  useEffect(() => {
    if (!stockVariantId) return;
    let active = true;
    setMovementsLoading(true);
    setMovementsError("");
    api.inventory.movements
      .list({ variantId: stockVariantId, page: movementPage, limit: HISTORY_LIMIT })
      .then((result) => {
        if (!active) return;
        setMovements(result.data);
        setMovementMeta(result.meta);
      })
      .catch((caught) => {
        if (!active) return;
        setMovementsError(getApiErrorMessage(caught));
      })
      .finally(() => {
        if (active) setMovementsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stockVariantId, movementPage, movementsReloadKey]);

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const hasFilters =
    Boolean(filters.productId || filters.flavorId) ||
    filters.availability !== "all" ||
    filters.status !== "all";

  const canCreate =
    !optionsLoading && products.length > 0 && flavors.length > 0 && presentations.length > 0;

  const openCreate = () => {
    setEditing(null);
    setFormProductId(filters.productId || products[0]?.id || "");
    setFormFlavorId(filters.flavorId || flavors[0]?.id || "");
    setFormPresentationId(presentations[0]?.id || "");
    setSku("");
    setPrice("");
    setWithoutStockControl(false);
    setStock("0");
    setIsAvailable(true);
    setIsActive(true);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (variant: Variant) => {
    setEditing(variant);
    setFormProductId(variant.productId);
    setFormFlavorId(variant.flavorId);
    setFormPresentationId(variant.presentationId);
    setSku(variant.sku ?? "");
    setPrice(centsToCopInput(variant.priceCents));
    setWithoutStockControl(variant.stock === null);
    setStock(variant.stock === null ? "0" : String(variant.stock));
    setIsAvailable(variant.isAvailable);
    setIsActive(variant.isActive);
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formProductId || !formFlavorId || !formPresentationId) {
      setFormError("Selecciona producto, sabor y presentacion.");
      return;
    }
    const priceCents = parseCopToCents(price);
    if (priceCents === null) {
      setFormError("Ingresa un precio valido en pesos colombianos.");
      return;
    }
    let stockValue: number | null = null;
    if (!withoutStockControl) {
      const parsedStock = Number(stock);
      if (!Number.isInteger(parsedStock) || parsedStock < 0) {
        setFormError("El stock debe ser un numero entero mayor o igual a 0.");
        return;
      }
      stockValue = parsedStock;
    }

    setSaving(true);
    setFormError("");
    try {
      const trimmedSku = sku.trim();
      const common = {
        productId: formProductId,
        flavorId: formFlavorId,
        presentationId: formPresentationId,
        priceCents,
        stock: stockValue,
        isAvailable,
        isActive,
      };
      if (editing) {
        await api.variants.update(editing.id, { ...common, sku: trimmedSku || null });
        notify("Variante actualizada.");
      } else {
        await api.variants.create({
          ...common,
          ...(trimmedSku ? { sku: trimmedSku } : {}),
        });
        notify("Variante creada.");
      }
      setModalOpen(false);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setFormError(getApiErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailability = async (variant: Variant) => {
    setTogglingId(variant.id);
    try {
      const updated = await api.variants.update(variant.id, {
        isAvailable: !variant.isAvailable,
      });
      setVariants((current) =>
        current.map((item) =>
          item.id === variant.id
            ? { ...item, isAvailable: updated.isAvailable, isActive: updated.isActive }
            : item,
        ),
      );
      notify(
        updated.isAvailable ? "Variante habilitada para venta." : "Variante pausada para venta.",
      );
    } catch (caught) {
      notify(getApiErrorMessage(caught), "error");
    } finally {
      setTogglingId("");
    }
  };

  const openStock = (variant: Variant) => {
    setStockVariant(variant);
    setMovementType("RESTOCK");
    setMovementQuantity("");
    setMovementNewStock(variant.stock === null ? "" : String(variant.stock));
    setMovementReason("");
    setMovementError("");
    setMovements([]);
    setMovementsError("");
    setMovementMeta({ page: 1, limit: HISTORY_LIMIT, total: 0, totalPages: 0 });
    setMovementPage(1);
    setMovementsReloadKey((key) => key + 1);
  };

  const closeStockModal = () => {
    if (savingMovement) return;
    setStockVariant(null);
  };

  const handleMovementSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stockVariant || stockVariant.stock === null) return;

    const trimmedReason = movementReason.trim();

    try {
      let payload: StockMovementInput;
      if (movementType === "RESTOCK") {
        const quantity = Number(movementQuantity);
        if (!movementQuantity.trim() || !Number.isInteger(quantity) || quantity < 1) {
          setMovementError("Ingresa una cantidad entera mayor o igual a 1.");
          return;
        }
        payload = {
          type: "RESTOCK" as const,
          variantId: stockVariant.id,
          quantity,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
        };
      } else {
        const newStock = Number(movementNewStock);
        if (!movementNewStock.trim() || !Number.isInteger(newStock) || newStock < 0) {
          setMovementError("Ingresa el nuevo stock total como entero mayor o igual a 0.");
          return;
        }
        if (trimmedReason.length < 3) {
          setMovementError("Indica el motivo del ajuste (minimo 3 caracteres).");
          return;
        }
        payload = {
          type: "ADJUSTMENT" as const,
          variantId: stockVariant.id,
          newStock,
          reason: trimmedReason,
        };
      }

      setSavingMovement(true);
      setMovementError("");
      const result = await api.inventory.movements.create(payload);
      setStockVariant(result.variant);
      setVariants((current) =>
        current.map((item) => (item.id === result.variant.id ? result.variant : item)),
      );
      setMovementQuantity("");
      setMovementNewStock(result.variant.stock === null ? "" : String(result.variant.stock));
      setMovementReason("");
      setMovementPage(1);
      setMovementsReloadKey((key) => key + 1);
      notify("Movimiento de stock registrado.");
    } catch (caught) {
      setMovementError(getApiErrorMessage(caught));
    } finally {
      setSavingMovement(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Inventario"
        description="Gestiona las variantes del catalogo: precios, stock y disponibilidad."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setReloadKey((key) => key + 1)}
              loading={loading}
            >
              <Icon name="refresh" className="h-4 w-4" />
              Actualizar
            </Button>
            <Button
              onClick={openCreate}
              disabled={!canCreate}
              title={
                canCreate
                  ? undefined
                  : "Necesitas al menos un producto, un sabor y una presentacion para crear variantes."
              }
            >
              <Icon name="plus" className="h-4 w-4" />
              Nueva variante
            </Button>
          </>
        }
      />

      {!optionsLoading && !optionsError && !canCreate ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Para crear variantes primero registra al menos un producto, un sabor y una presentacion en
          sus secciones correspondientes.
        </div>
      ) : null}

      {optionsError ? (
        <div className="mb-5">
          <ErrorBanner
            message={`No se pudieron cargar las opciones del formulario: ${optionsError}`}
            onRetry={() => setOptionsReloadKey((key) => key + 1)}
          />
        </div>
      ) : null}

      <Card className="mb-5">
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
          <Field label="Producto" className="lg:col-span-3">
            <select
              value={filters.productId}
              onChange={(event) => updateFilter("productId", event.target.value)}
              className={selectClass}
              disabled={optionsLoading}
            >
              <option value="">Todos los productos</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sabor" className="lg:col-span-3">
            <select
              value={filters.flavorId}
              onChange={(event) => updateFilter("flavorId", event.target.value)}
              className={selectClass}
              disabled={optionsLoading}
            >
              <option value="">Todos los sabores</option>
              {flavors.map((flavor) => (
                <option key={flavor.id} value={flavor.id}>
                  {flavor.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Venta" className="lg:col-span-2">
            <select
              value={filters.availability}
              onChange={(event) =>
                updateFilter("availability", event.target.value as FilterState["availability"])
              }
              className={selectClass}
            >
              <option value="all">Todas</option>
              <option value="available">Disponibles</option>
              <option value="unavailable">Pausadas</option>
            </select>
          </Field>
          <Field label="Estado" className="lg:col-span-2">
            <select
              value={filters.status}
              onChange={(event) =>
                updateFilter("status", event.target.value as FilterState["status"])
              }
              className={selectClass}
            >
              <option value="all">Todos</option>
              <option value="active">Activas</option>
              <option value="inactive">Inactivas</option>
            </select>
          </Field>
          <div className="flex items-end lg:col-span-2">
            {hasFilters ? (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setFilters(INITIAL_FILTERS);
                  setPage(1);
                }}
              >
                Limpiar filtros
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {error ? (
        <div className="mb-5">
          <ErrorBanner message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <p className="text-sm text-stone-500">
            {meta.total} variante{meta.total === 1 ? "" : "s"}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && variants.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : variants.length === 0 ? (
          <EmptyState
            title="No hay variantes"
            description={
              hasFilters
                ? "No se encontraron variantes con estos filtros."
                : "Crea variantes para publicar productos con sabor, presentacion y precio."
            }
            action={
              canCreate ? (
                <Button size="sm" onClick={openCreate}>
                  <Icon name="plus" className="h-4 w-4" />
                  Nueva variante
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Variante</th>
                  <th className="px-5 py-3 font-medium">SKU</th>
                  <th className="px-5 py-3 font-medium">Precio</th>
                  <th className="px-5 py-3 font-medium">Stock</th>
                  <th className="px-5 py-3 font-medium">Venta</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {variants.map((variant) => (
                  <tr key={variant.id} className="transition hover:bg-stone-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-stone-800">{variant.product.name}</p>
                      <p className="text-xs text-stone-500">
                        {variant.flavor.name} · {variant.presentation.name}
                      </p>
                      <p className="text-[11px] text-stone-400">
                        {variant.presentation.weightGrams} g
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-stone-500">
                      {variant.sku || "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-stone-800">
                      {formatCop(variant.priceCents)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <StockCell stock={variant.stock} />
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
                          variant.isAvailable
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                            : "bg-stone-100 text-stone-600 ring-stone-500/20",
                        )}
                      >
                        <span
                          className={cx(
                            "h-1.5 w-1.5 rounded-full",
                            variant.isAvailable ? "bg-emerald-500" : "bg-stone-400",
                          )}
                        />
                        {variant.isAvailable ? "Disponible" : "Pausada"}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <ActiveBadge active={variant.isActive} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openStock(variant)}>
                          <Icon name="box" className="h-4 w-4" />
                          Stock
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => openEdit(variant)}>
                          <Icon name="edit" className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          variant={variant.isAvailable ? "ghost" : "secondary"}
                          size="sm"
                          loading={togglingId === variant.id}
                          onClick={() => void toggleAvailability(variant)}
                        >
                          {variant.isAvailable ? "Pausar" : "Habilitar"}
                        </Button>
                      </div>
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
        open={modalOpen}
        title={editing ? "Editar variante" : "Nueva variante"}
        description="Cada variante combina un producto, un sabor y una presentacion."
        onClose={closeModal}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="variant-form" loading={saving}>
              {editing ? "Guardar cambios" : "Crear variante"}
            </Button>
          </>
        }
      >
        <form id="variant-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Producto" htmlFor="variant-product">
              <select
                id="variant-product"
                value={formProductId}
                onChange={(event) => setFormProductId(event.target.value)}
                className={selectClass}
              >
                <option value="">Selecciona</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sabor" htmlFor="variant-flavor">
              <select
                id="variant-flavor"
                value={formFlavorId}
                onChange={(event) => setFormFlavorId(event.target.value)}
                className={selectClass}
              >
                <option value="">Selecciona</option>
                {flavors.map((flavor) => (
                  <option key={flavor.id} value={flavor.id}>
                    {flavor.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Presentacion" htmlFor="variant-presentation">
              <select
                id="variant-presentation"
                value={formPresentationId}
                onChange={(event) => setFormPresentationId(event.target.value)}
                className={selectClass}
              >
                <option value="">Selecciona</option>
                {presentations.map((presentation) => (
                  <option key={presentation.id} value={presentation.id}>
                    {presentation.name} ({presentation.weightGrams} g)
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="SKU"
              htmlFor="variant-sku"
              hint="Opcional. Codigo interno de la variante."
            >
              <input
                id="variant-sku"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                maxLength={64}
                placeholder="Ej. CAF-VAI-500"
                className={inputClass}
              />
            </Field>
            <Field
              label="Precio (COP)"
              htmlFor="variant-price"
              hint="Ingresa el precio en pesos colombianos."
            >
              <input
                id="variant-price"
                type="number"
                min={0}
                step={50}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="18000"
                className={inputClass}
                required
              />
            </Field>
          </div>

          <div className="space-y-3 rounded-xl border border-stone-200 p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={withoutStockControl}
                onChange={(event) => setWithoutStockControl(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
              />
              Sin control de stock
            </label>
            {!withoutStockControl ? (
              <Field
                label="Unidades en stock"
                htmlFor="variant-stock"
                hint={
                  editing
                    ? "El cambio quedara registrado como ajuste en el historial de stock."
                    : "Puedes registrar entradas y ajustes desde el boton Stock."
                }
              >
                <input
                  id="variant-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
            ) : (
              <p className="text-xs text-stone-500">
                Si no controlas stock, la variante no dependera de existencias para venderse.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(event) => setIsAvailable(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
              />
              Disponible para venta
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
              />
              Variante activa
            </label>
          </div>

          {formError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={stockVariant !== null}
        title="Stock y movimientos"
        description={
          stockVariant
            ? `${stockVariant.product.name} · ${stockVariant.flavor.name} · ${stockVariant.presentation.name}`
            : undefined
        }
        onClose={closeStockModal}
        size="xl"
        footer={
          stockVariant && currentStock !== null ? (
            <>
              <Button variant="secondary" onClick={closeStockModal} disabled={savingMovement}>
                Cerrar
              </Button>
              <Button type="submit" form="stock-movement-form" loading={savingMovement}>
                Registrar movimiento
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={closeStockModal}>
              Cerrar
            </Button>
          )
        }
      >
        {stockVariant ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                  Stock actual
                </p>
                <p className="mt-0.5 text-2xl font-semibold text-stone-900">
                  {currentStock === null ? "Sin control" : `${currentStock} unidades`}
                </p>
              </div>
              <StockCell stock={currentStock} />
            </div>

            {currentStock === null ? (
              <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Esta variante no tiene control de stock. Activa el control editando la variante
                  para registrar movimientos.
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const variant = stockVariant;
                    setStockVariant(null);
                    openEdit(variant);
                  }}
                >
                  Editar variante
                </Button>
              </div>
            ) : (
              <form id="stock-movement-form" onSubmit={handleMovementSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMovementType("RESTOCK");
                      setMovementError("");
                    }}
                    className={cx(
                      "rounded-lg px-3 py-2 text-sm font-medium transition",
                      movementType === "RESTOCK"
                        ? "bg-white text-stone-900 shadow-sm"
                        : "text-stone-500 hover:text-stone-700",
                    )}
                  >
                    Entrada de stock
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMovementType("ADJUSTMENT");
                      setMovementError("");
                    }}
                    className={cx(
                      "rounded-lg px-3 py-2 text-sm font-medium transition",
                      movementType === "ADJUSTMENT"
                        ? "bg-white text-stone-900 shadow-sm"
                        : "text-stone-500 hover:text-stone-700",
                    )}
                  >
                    Ajustar stock
                  </button>
                </div>

                {movementType === "RESTOCK" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Unidades que ingresan"
                      htmlFor="movement-quantity"
                      hint="Se sumaran al stock actual."
                    >
                      <input
                        id="movement-quantity"
                        type="number"
                        min={1}
                        step={1}
                        value={movementQuantity}
                        onChange={(event) => setMovementQuantity(event.target.value)}
                        className={inputClass}
                        placeholder="Ej. 12"
                        required
                      />
                    </Field>
                    <Field label="Motivo / proveedor" htmlFor="movement-reason" hint="Opcional.">
                      <input
                        id="movement-reason"
                        value={movementReason}
                        onChange={(event) => setMovementReason(event.target.value)}
                        maxLength={300}
                        className={inputClass}
                        placeholder="Ej. Compra a proveedor"
                      />
                    </Field>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Nuevo stock total"
                      htmlFor="movement-new-stock"
                      hint="Reemplaza el stock actual y registra la diferencia."
                    >
                      <input
                        id="movement-new-stock"
                        type="number"
                        min={0}
                        step={1}
                        value={movementNewStock}
                        onChange={(event) => setMovementNewStock(event.target.value)}
                        className={inputClass}
                        required
                      />
                    </Field>
                    <Field label="Motivo del ajuste" htmlFor="movement-adjust-reason">
                      <textarea
                        id="movement-adjust-reason"
                        value={movementReason}
                        onChange={(event) => setMovementReason(event.target.value)}
                        maxLength={300}
                        className={textareaClass}
                        placeholder="Ej. Producto danado o conteo fisico"
                        required
                      />
                    </Field>
                  </div>
                )}

                {movementError ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {movementError}
                  </p>
                ) : null}
              </form>
            )}

            <div className="border-t border-stone-200 pt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">Historial de movimientos</h3>
                  <p className="text-xs text-stone-500">
                    Entradas, ajustes, consumos y restauraciones de esta variante.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={movementsLoading}
                  onClick={() => setMovementsReloadKey((key) => key + 1)}
                >
                  <Icon name="refresh" className="h-4 w-4" />
                  Actualizar
                </Button>
              </div>

              {movementsError ? (
                <ErrorBanner
                  message={movementsError}
                  onRetry={() => setMovementsReloadKey((key) => key + 1)}
                />
              ) : movementsLoading && movements.length === 0 ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
                  ))}
                </div>
              ) : movements.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
                  Aun no hay movimientos registrados para esta variante.
                </div>
              ) : (
                <div className={cx("overflow-x-auto", movementsLoading && "opacity-60")}>
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Movimiento</th>
                        <th className="px-3 py-2 font-medium">Cambio</th>
                        <th className="px-3 py-2 font-medium">Stock</th>
                        <th className="px-3 py-2 font-medium">Motivo</th>
                        <th className="px-3 py-2 font-medium">Registrado por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {movements.map((movement) => {
                        const typeMeta = STOCK_MOVEMENT_TYPE_META[movement.type];
                        return (
                          <tr key={movement.id} className="align-top">
                            <td className="px-3 py-2.5">
                              <span
                                className={cx(
                                  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                                  typeMeta.className,
                                )}
                              >
                                <span
                                  className={cx("h-1.5 w-1.5 rounded-full", typeMeta.dotClassName)}
                                />
                                {typeMeta.label}
                              </span>
                              {movement.order ? (
                                <p className="mt-1 text-[11px] text-stone-500">
                                  Pedido {movement.order.orderNumber}
                                </p>
                              ) : null}
                            </td>
                            <td
                              className={cx(
                                "whitespace-nowrap px-3 py-2.5 font-semibold",
                                movement.quantity < 0 ? "text-rose-700" : "text-emerald-700",
                              )}
                            >
                              {formatStockDelta(movement.quantity)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-stone-600">
                              {movement.previousStock === null
                                ? "Sin control"
                                : movement.previousStock}
                              {" -> "}
                              {movement.newStock === null ? "Sin control" : movement.newStock}
                            </td>
                            <td className="max-w-[220px] px-3 py-2.5 text-stone-600">
                              {movement.reason || "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-stone-600">
                              <p>
                                {movement.createdByName || movement.createdBy?.name || "Sistema"}
                              </p>
                              <p className="mt-0.5 text-[11px] text-stone-400">
                                {formatDate(movement.createdAt)}
                              </p>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <Pagination meta={movementMeta} onChange={(nextPage) => setMovementPage(nextPage)} />
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function StockCell({ stock }: { stock: number | null }) {
  if (stock === null) {
    return (
      <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-600/20">
        Sin control
      </span>
    );
  }
  if (stock === 0) {
    return (
      <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-600/20">
        Agotado
      </span>
    );
  }
  if (stock <= 5) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="font-medium text-amber-700">{stock}</span>
        <span className="text-[11px] text-amber-600">Stock bajo</span>
      </span>
    );
  }
  return <span className="text-stone-700">{stock}</span>;
}
