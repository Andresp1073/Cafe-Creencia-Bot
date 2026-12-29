import { useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { LoginResult } from "../lib/types";
import { Button, cx, Field, inputClass } from "../components/ui";
import { Icon } from "../components/Icon";

const HIGHLIGHTS = [
  {
    icon: "orders" as const,
    title: "Pedidos en tiempo real",
    description: "Revisa, confirma y actualiza cada pedido recibido desde Telegram.",
  },
  {
    icon: "inventory" as const,
    title: "Catalogo e inventario",
    description: "Administra productos, sabores, presentaciones y disponibilidad.",
  },
  {
    icon: "customers" as const,
    title: "Clientes organizados",
    description: "Consulta el historial, direcciones y datos de contacto de tus clientes.",
  },
];

export function LoginPage({ onSuccess }: { onSuccess: (result: LoginResult) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Ingresa tu correo y contrasena.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await api.auth.login(email.trim(), password);
      onSuccess(result);
    } catch (caught) {
      setError(getApiErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-stone-100 lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-stone-950 px-12 py-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-amber-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-orange-700/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <img
            src="/favicon.png"
            alt="Cafe Creencia"
            className="h-11 w-11 rounded-xl object-cover"
          />
          <div>
            <p className="text-lg font-semibold leading-tight">Cafe Creencia</p>
            <p className="text-xs text-stone-400">Panel administrativo</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.2em] text-amber-400">
            Gestion diaria
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Todo tu negocio de cafe, en un solo lugar.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-stone-300">
            Atiende los pedidos que llegan por el bot de Telegram y mantén tu catalogo al dia sin
            salir del panel.
          </p>

          <div className="mt-10 space-y-5">
            {HIGHLIGHTS.map((item) => (
              <div key={item.title} className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-amber-300">
                  <Icon name={item.icon} className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-sm text-stone-400">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-stone-500">
          Acceso exclusivo para el equipo de Cafe Creencia.
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img
              src="/favicon.png"
              alt="Cafe Creencia"
              className="h-11 w-11 rounded-xl object-cover"
            />
            <div>
              <p className="text-lg font-semibold leading-tight text-stone-900">Cafe Creencia</p>
              <p className="text-xs text-stone-500">Panel administrativo</p>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-stone-900">Iniciar sesion</h2>
            <p className="mt-1 text-sm text-stone-500">
              Ingresa con tu cuenta de administrador o equipo.
            </p>

            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              <Field label="Correo electronico" htmlFor="email">
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={inputClass}
                  placeholder="tu@cafecreencia.com"
                />
              </Field>

              <Field label="Contrasena" htmlFor="password">
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={cx(inputClass, "pr-10")}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-stone-500 transition hover:text-stone-800"
                    aria-label={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
                    title={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
                    aria-pressed={showPassword}
                  >
                    <Icon name={showPassword ? "eyeOff" : "eye"} className="h-5 w-5" />
                  </button>
                </div>
              </Field>

              {error ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                >
                  {error}
                </div>
              ) : null}

              <Button type="submit" loading={loading} className="w-full py-2.5">
                Entrar al panel
              </Button>
            </form>
          </div>

        </div>
      </section>
    </div>
  );
}
