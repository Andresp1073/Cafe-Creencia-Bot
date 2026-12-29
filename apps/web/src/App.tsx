import { useEffect, useState } from "react";
import { sileo } from "sileo";
import { api, ApiError, getApiErrorMessage } from "./lib/api";
import type { AdminUser, LoginResult, Notify } from "./lib/types";
import { Layout } from "./components/Layout";
import { Spinner } from "./components/ui";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductsPage } from "./pages/ProductsPage";
import { FlavorsPage } from "./pages/FlavorsPage";
import { PresentationsPage } from "./pages/PresentationsPage";
import { VariantsPage } from "./pages/VariantsPage";
import { CustomersPage } from "./pages/CustomersPage";
import { ProfilePage } from "./pages/ProfilePage";

const KNOWN_PATHS = new Set([
  "/dashboard",
  "/orders",
  "/products",
  "/flavors",
  "/presentations",
  "/inventory",
  "/customers",
  "/profile",
]);

interface Route {
  path: string;
  query: URLSearchParams;
}

const parseHash = (): Route => {
  const raw = window.location.hash.replace(/^#/, "") || "/dashboard";
  const [rawPath, queryPart = ""] = raw.split("?");
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  if (path === "/" || path === "") {
    return { path: "/dashboard", query: new URLSearchParams(queryPart) };
  }
  if (!KNOWN_PATHS.has(path)) {
    return { path: "/dashboard", query: new URLSearchParams(queryPart) };
  }
  return { path, query: new URLSearchParams(queryPart) };
};

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash());
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const notify: Notify = (message, tone = "success") => {
    if (tone === "error") {
      sileo.error({ title: message });
      return;
    }
    sileo.success({ title: message });
  };

  const navigate = (path: string) => {
    const nextHash = `#${path}`;
    if (window.location.hash === nextHash) {
      setRoute(parseHash());
    } else {
      window.location.hash = nextHash;
    }
  };

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const session = await api.auth.me({ suppressUnauthorized: true });
        if (active) setUser(session.user);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthReady(true);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      notify("Tu sesión expiró. Vuelve a iniciar sesión.", "error");
    };
    window.addEventListener("cc:unauthorized", onUnauthorized);
    return () => window.removeEventListener("cc:unauthorized", onUnauthorized);
  }, []);

  const handleLoginSuccess = (result: LoginResult) => {
    setUser(result.user);
    navigate("/dashboard");
    notify(`Bienvenido, ${result.user.name}.`);
  };

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } catch (caught) {
      if (!(caught instanceof ApiError) || caught.status !== 401) {
        notify(getApiErrorMessage(caught), "error");
        return;
      }
    }

    setUser(null);
    navigate("/dashboard");
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-100 text-stone-500">
        <img src="/favicon.png" alt="Cafe Creencia" className="h-12 w-12 rounded-xl object-cover" />
        <Spinner className="h-6 w-6 text-amber-600" />
        <p className="text-sm">Cargando panel...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={handleLoginSuccess} />;
  }

  const renderPage = () => {
    switch (route.path) {
      case "/orders":
        return (
          <OrdersPage
            notify={notify}
            initialStatus={route.query.get("status") ?? ""}
            initialOrderId={route.query.get("order") ?? ""}
          />
        );
      case "/products":
        return <ProductsPage notify={notify} />;
      case "/flavors":
        return <FlavorsPage notify={notify} />;
      case "/presentations":
        return <PresentationsPage notify={notify} />;
      case "/inventory":
        return <VariantsPage notify={notify} />;
      case "/customers":
        return <CustomersPage />;
      case "/profile":
        return <ProfilePage user={user} onUserUpdated={setUser} notify={notify} />;
      case "/dashboard":
      default:
        return <DashboardPage user={user} navigate={navigate} />;
    }
  };

  return (
    <Layout
      user={user}
      currentPath={route.path}
      onNavigate={navigate}
      onLogout={() => void handleLogout()}
    >
      {renderPage()}
    </Layout>
  );
}
