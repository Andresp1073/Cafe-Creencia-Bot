import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { Notify, PaginationMeta, Presentation } from "../lib/types";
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
} from "../components/ui";
import { Icon } from "../components/Icon";

const PAGE_LIMIT = 10;

const formatWeight = (grams: number) =>
  grams >= 1000 && grams % 100 === 0
    ? `${(grams / 1000).toLocaleString("es-CO", { maximumFractionDigits: 2 })} kg`
    : `${grams.toLocaleString("es-CO")} g`;

export function PresentationsPage({ notify }: { notify: Notify }) {
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [togglingId, setTogglingId] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Presentation | null>(null);
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.presentations
      .list({
        page,
        limit: PAGE_LIMIT,
        isActive: statusFilter === "all" ? undefined : statusFilter === "active",
      })
      .then((result) => {
        if (!active) return;
        setPresentations(result.data);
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
  }, [page, statusFilter, reloadKey]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setWeight("");
    setIsActive(true);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (presentation: Presentation) => {
    setEditing(presentation);
    setName(presentation.name);
    setWeight(String(presentation.weightGrams));
    setIsActive(presentation.isActive);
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
    const weightGrams = Number(weight);
    if (!Number.isInteger(weightGrams) || weightGrams < 1 || weightGrams > 100000) {
      setFormError("El peso debe ser un numero entero entre 1 y 100000 gramos.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        await api.presentations.update(editing.id, {
          name: name.trim(),
          weightGrams,
          isActive,
        });
        notify("Presentación actualizada.");
      } else {
        await api.presentations.create({
          name: name.trim(),
          weightGrams,
          isActive,
        });
        notify("Presentación creada.");
      }
      setModalOpen(false);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setFormError(getApiErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (presentation: Presentation) => {
    setTogglingId(presentation.id);
    try {
      const updated = await api.presentations.update(presentation.id, {
        isActive: !presentation.isActive,
      });
      setPresentations((current) =>
        current.map((item) =>
          item.id === presentation.id ? { ...item, isActive: updated.isActive } : item,
        ),
      );
      notify(updated.isActive ? "Presentación activada." : "Presentación desactivada.");
    } catch (caught) {
      notify(getApiErrorMessage(caught), "error");
    } finally {
      setTogglingId("");
    }
  };

  return (
    <div>
      <PageHeader
        title="Presentaciones"
        description="Administra los formatos y pesos disponibles del catalogo."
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
              Nueva presentacion
            </Button>
          </>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
          <Field label="Estado" className="w-full sm:w-56">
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
          {statusFilter !== "all" ? (
            <Button
              variant="secondary"
              onClick={() => {
                setStatusFilter("all");
                setPage(1);
              }}
            >
              Limpiar filtro
            </Button>
          ) : null}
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
            {meta.total} presentacion{meta.total === 1 ? "" : "es"}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && presentations.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : presentations.length === 0 ? (
          <EmptyState
            title="No hay presentaciones"
            description={
              statusFilter !== "all"
                ? "No se encontraron presentaciones con este filtro."
                : "Crea la primera presentacion para usarla en las variantes."
            }
            action={
              <Button size="sm" onClick={openCreate}>
                <Icon name="plus" className="h-4 w-4" />
                Nueva presentacion
              </Button>
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Presentacion</th>
                  <th className="px-5 py-3 font-medium">Peso</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 font-medium">Actualizado</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {presentations.map((presentation) => (
                  <tr key={presentation.id} className="transition hover:bg-stone-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                          <Icon name="presentations" className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-stone-800">{presentation.name}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-stone-700">
                      {formatWeight(presentation.weightGrams)}
                      <span className="ml-1 text-xs text-stone-400">
                        ({presentation.weightGrams} g)
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <ActiveBadge active={presentation.isActive} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-stone-500">
                      {formatDate(presentation.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEdit(presentation)}
                        >
                          <Icon name="edit" className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          variant={presentation.isActive ? "ghost" : "secondary"}
                          size="sm"
                          loading={togglingId === presentation.id}
                          onClick={() => void toggleStatus(presentation)}
                        >
                          {presentation.isActive ? "Desactivar" : "Activar"}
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
        title={editing ? "Editar presentacion" : "Nueva presentacion"}
        description="Define el nombre y peso en gramos de la presentacion."
        onClose={closeModal}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="presentation-form" loading={saving}>
              {editing ? "Guardar cambios" : "Crear presentacion"}
            </Button>
          </>
        }
      >
        <form id="presentation-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nombre" htmlFor="presentation-name">
            <input
              id="presentation-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              placeholder="Ej. Bolsa 500 g"
              className={inputClass}
              required
            />
          </Field>
          <Field
            label="Peso en gramos"
            htmlFor="presentation-weight"
            hint="Numero entero entre 1 y 100000."
          >
            <input
              id="presentation-weight"
              type="number"
              min={1}
              max={100000}
              step={1}
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              placeholder="500"
              className={inputClass}
              required
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
            />
            Presentacion activa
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
