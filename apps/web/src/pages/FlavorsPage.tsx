import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { Flavor, Notify, PaginationMeta } from "../lib/types";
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

export function FlavorsPage({ notify }: { notify: Notify }) {
  const [flavors, setFlavors] = useState<Flavor[]>([]);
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
  const [editing, setEditing] = useState<Flavor | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.flavors
      .list({
        page,
        limit: PAGE_LIMIT,
        isActive: statusFilter === "all" ? undefined : statusFilter === "active",
      })
      .then((result) => {
        if (!active) return;
        setFlavors(result.data);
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
    setDescription("");
    setIsActive(true);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (flavor: Flavor) => {
    setEditing(flavor);
    setName(flavor.name);
    setDescription(flavor.description ?? "");
    setIsActive(flavor.isActive);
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
      if (editing) {
        await api.flavors.update(editing.id, {
          name: name.trim(),
          description: trimmedDescription || null,
          isActive,
        });
        notify("Sabor actualizado.");
      } else {
        await api.flavors.create({
          name: name.trim(),
          ...(trimmedDescription ? { description: trimmedDescription } : {}),
          isActive,
        });
        notify("Sabor creado.");
      }
      setModalOpen(false);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setFormError(getApiErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (flavor: Flavor) => {
    setTogglingId(flavor.id);
    try {
      const updated = await api.flavors.update(flavor.id, { isActive: !flavor.isActive });
      setFlavors((current) =>
        current.map((item) =>
          item.id === flavor.id ? { ...item, isActive: updated.isActive } : item,
        ),
      );
      notify(updated.isActive ? "Sabor activado." : "Sabor desactivado.");
    } catch (caught) {
      notify(getApiErrorMessage(caught), "error");
    } finally {
      setTogglingId("");
    }
  };

  return (
    <div>
      <PageHeader
        title="Sabores"
        description="Administra los sabores disponibles para las variantes del catalogo."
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
              Nuevo sabor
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
            {meta.total} sabor{meta.total === 1 ? "" : "es"}
          </p>
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-stone-400">
              <Spinner className="h-4 w-4" />
              Cargando...
            </span>
          ) : null}
        </div>

        {loading && flavors.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : flavors.length === 0 ? (
          <EmptyState
            title="No hay sabores"
            description={
              statusFilter !== "all"
                ? "No se encontraron sabores con este filtro."
                : "Crea el primer sabor para usarlo en las variantes."
            }
            action={
              <Button size="sm" onClick={openCreate}>
                <Icon name="plus" className="h-4 w-4" />
                Nuevo sabor
              </Button>
            }
          />
        ) : (
          <div className={cx("overflow-x-auto transition", loading && "opacity-60")}>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Sabor</th>
                  <th className="px-5 py-3 font-medium">Descripcion</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 font-medium">Actualizado</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {flavors.map((flavor) => (
                  <tr key={flavor.id} className="transition hover:bg-stone-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                          <Icon name="flavors" className="h-4 w-4" />
                        </div>
                        <span className="font-medium text-stone-800">{flavor.name}</span>
                      </div>
                    </td>
                    <td className="max-w-md px-5 py-3 text-sm text-stone-600">
                      {flavor.description || (
                        <span className="text-stone-400">Sin descripcion</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <ActiveBadge active={flavor.isActive} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-stone-500">
                      {formatDate(flavor.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(flavor)}>
                          <Icon name="edit" className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          variant={flavor.isActive ? "ghost" : "secondary"}
                          size="sm"
                          loading={togglingId === flavor.id}
                          onClick={() => void toggleStatus(flavor)}
                        >
                          {flavor.isActive ? "Desactivar" : "Activar"}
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
        title={editing ? "Editar sabor" : "Nuevo sabor"}
        description="Los sabores se combinan con productos y presentaciones."
        onClose={closeModal}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="flavor-form" loading={saving}>
              {editing ? "Guardar cambios" : "Crear sabor"}
            </Button>
          </>
        }
      >
        <form id="flavor-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nombre" htmlFor="flavor-name">
            <input
              id="flavor-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              placeholder="Ej. Vainilla"
              className={inputClass}
              required
            />
          </Field>
          <Field
            label="Descripcion"
            htmlFor="flavor-description"
            hint="Opcional. Maximo 500 caracteres."
          >
            <textarea
              id="flavor-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Describe el sabor"
              className={textareaClass}
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
            />
            Sabor activo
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
