import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { Notify, PaginationMeta, ProductSummary } from "../lib/types";
import { formatDate } from "../lib/format";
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

export function ProductsPage({ notify }: { notify: Notify }) {
  const [products, setProducts] = useState<ProductSummary[]>([]);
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
  const [togglingId, setTogglingId] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductSummary | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.products
      .list({
        page,
        limit: PAGE_LIMIT,
        q: appliedQuery.trim() || undefined,
        isActive: statusFilter === "all" ? undefined : statusFilter === "active",
      })
      .then((result) => {
        if (!active) return;
        setProducts(result.data);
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

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setImageUrl("");
    setIsActive(true);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (product: ProductSummary) => {
    setEditing(product);
    setName(product.name);
    setDescription(product.description ?? "");
    setImageUrl(product.imageUrl ?? "");
    setIsActive(product.isActive);
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFormError("El nombre debe tener al menos 2 caracteres.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const trimmedDescription = description.trim();
      const trimmedImageUrl = imageUrl.trim();
      if (editing) {
        await api.products.update(editing.id, {
          name: name.trim(),
          description: trimmedDescription || null,
          imageUrl: trimmedImageUrl || null,
          isActive,
        });
        notify("Producto actualizado.");
      } else {
        await api.products.create({
          name: name.trim(),
          ...(trimmedDescription ? { description: trimmedDescription } : {}),
          ...(trimmedImageUrl ? { imageUrl: trimmedImageUrl } : {}),
          isActive,
        });
        notify("Producto creado.");
      }
      setModalOpen(false);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setFormError(getApiErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (product: ProductSummary) => {
    setTogglingId(product.id);
    try {
      const updated = await api.products.setStatus(product.id, !product.isActive);
      setProducts((current) =>
        current.map((item) =>
          item.id === product.id ? { ...item, isActive: updated.isActive } : item,
        ),
      );
      notify(updated.isActive ? "Producto activado." : "Producto desactivado.");
    } catch (caught) {
      notify(getApiErrorMessage(caught), "error");
    } finally {
      setTogglingId("");
    }
  };

  const hasFilters = Boolean(appliedQuery || statusFilter !== "all");

  return (
    <div>
      <PageHeader
        title="Productos"
        description="Administra los productos base que se muestran en el catalogo."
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
            <Button onClick={openCreate}>
              <Icon name="plus" className="h-4 w-4" />
              Nuevo producto
            </Button>
          </>
        }
      />

      <Card className="mb-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setAppliedQuery(query);
          }}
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
                placeholder="Nombre del producto"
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
            {meta.total} producto{meta.total === 1 ? "" : "s"}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && products.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            title="No hay productos"
            description={
              hasFilters
                ? "No se encontraron productos con estos filtros."
                : "Crea el primer producto para empezar a armar el catalogo."
            }
            action={
              <Button size="sm" onClick={openCreate}>
                <Icon name="plus" className="h-4 w-4" />
                Nuevo producto
              </Button>
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Producto</th>
                  <th className="px-5 py-3 font-medium">Descripcion</th>
                  <th className="px-5 py-3 text-center font-medium">Variantes</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 font-medium">Actualizado</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((product) => (
                  <tr key={product.id} className="transition hover:bg-stone-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <ProductThumb src={product.imageUrl} name={product.name} />
                        <span className="font-medium text-stone-800">{product.name}</span>
                      </div>
                    </td>
                    <td className="max-w-xs px-5 py-3">
                      <p className="line-clamp-2 text-sm text-stone-600">
                        {product.description || (
                          <span className="text-stone-400">Sin descripcion</span>
                        )}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-center text-stone-700">
                      {product._count?.variants ?? 0}
                    </td>
                    <td className="px-5 py-3">
                      <ActiveBadge active={product.isActive} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-stone-500">
                      {formatDate(product.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(product)}>
                          <Icon name="edit" className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          variant={product.isActive ? "ghost" : "secondary"}
                          size="sm"
                          loading={togglingId === product.id}
                          onClick={() => void toggleStatus(product)}
                        >
                          {product.isActive ? "Desactivar" : "Activar"}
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
        title={editing ? "Editar producto" : "Nuevo producto"}
        description="Los productos activos se muestran en el catalogo del bot."
        onClose={closeModal}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="product-form" loading={saving}>
              {editing ? "Guardar cambios" : "Crear producto"}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nombre" htmlFor="product-name">
            <input
              id="product-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              placeholder="Ej. Cafe molido"
              className={inputClass}
              required
            />
          </Field>
          <Field
            label="Descripcion"
            htmlFor="product-description"
            hint="Opcional. Maximo 1000 caracteres."
          >
            <textarea
              id="product-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Describe el producto para el catalogo"
              className={textareaClass}
            />
          </Field>
          <Field
            label="URL de imagen"
            htmlFor="product-image"
            hint="Opcional. Debe iniciar con https:// o http://."
          >
            <input
              id="product-image"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              maxLength={2000}
              placeholder="https://..."
              className={inputClass}
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
            />
            Activo en el catalogo
          </label>
          {formError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}

function ProductThumb({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
        <Icon name="coffee" className="h-5 w-5" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 object-cover"
    />
  );
}
