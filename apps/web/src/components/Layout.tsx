import { useEffect, useState, type ReactNode } from "react";
import type { AdminUser } from "../lib/types";
import { cx, Button } from "./ui";
import { Icon, type IconName } from "./Icon";

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
}

const NAV_ITEMS: NavItem[] = [
  { path: "/dashboard", label: "Resumen", icon: "dashboard" },
  { path: "/orders", label: "Pedidos", icon: "orders" },
  { path: "/products", label: "Productos", icon: "products" },
  { path: "/flavors", label: "Sabores", icon: "flavors" },
  { path: "/presentations", label: "Presentaciones", icon: "presentations" },
  { path: "/inventory", label: "Inventario", icon: "inventory" },
  { path: "/customers", label: "Clientes", icon: "customers" },
];

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Resumen",
  "/orders": "Pedidos",
  "/products": "Productos",
  "/flavors": "Sabores",
  "/presentations": "Presentaciones",
  "/inventory": "Inventario",
  "/customers": "Clientes",
  "/profile": "Mi perfil",
};

export function Layout({
  user,
  currentPath,
  onNavigate,
  onLogout,
  children,
}: {
  user: AdminUser;
  currentPath: string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [currentPath]);

  const navigate = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen bg-stone-100">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Cerrar menu"
          className="fixed inset-0 z-30 bg-stone-950/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-stone-900 text-stone-300 transition-transform duration-200",
          collapsed ? "lg:-translate-x-full" : "lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-5">
          <div className="flex items-center gap-3">
            <img
              src="/favicon.png"
              alt="Cafe Creencia"
              className="h-10 w-10 rounded-xl object-cover"
            />
            <div>
              <p className="font-semibold leading-tight text-white">Cafe Creencia</p>
              <p className="text-xs text-stone-400">Panel administrativo</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar navegacion"
          >
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                aria-label={item.label}
                className={cx(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition",
                  active
                    ? "bg-amber-500/15 text-amber-300"
                    : "text-stone-400 hover:bg-stone-800 hover:text-white",
                )}
              >
                <Icon name={item.icon} className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-stone-800 p-4">
          <Button
            variant="ghost"
            className="w-full justify-start text-stone-400 hover:bg-stone-800 hover:text-white"
            onClick={onLogout}
          >
            <Icon name="logout" className="h-4 w-4 shrink-0" />
            <span>Cerrar sesion</span>
          </Button>
        </div>
      </aside>

      <div
        className={cx(
          "flex min-h-screen flex-col transition-[padding] duration-200",
          collapsed ? "lg:pl-0" : "lg:pl-64",
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden"
              aria-label="Abrir navegacion"
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              className="hidden rounded-lg p-2 text-stone-600 transition hover:bg-stone-100 lg:inline-flex"
              aria-label={collapsed ? "Mostrar menu lateral" : "Ocultar menu lateral"}
              title={collapsed ? "Mostrar menu lateral" : "Ocultar menu lateral"}
            >
              <Icon name="sidebar" className="h-5 w-5" />
            </button>
            <p className="text-sm font-medium text-stone-700">
              {ROUTE_TITLES[currentPath] ?? "Panel"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="flex items-center gap-3 rounded-xl px-2 py-1 text-right transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
              aria-label="Abrir mi perfil"
              title="Configurar mi perfil"
            >
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium leading-tight text-stone-800">{user.name}</p>
                <p className="text-xs text-stone-500">{user.email}</p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-sm font-semibold text-amber-800">
                {user.name.trim().charAt(0).toUpperCase() || "A"}
              </div>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
