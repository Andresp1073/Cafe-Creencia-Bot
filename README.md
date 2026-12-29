# Cafe Creencia

Plataforma de venta de café molido y en grano. Consta de un **bot de Telegram** para los clientes, un **panel administrativo web** para el equipo y una **API REST** central sobre **PostgreSQL + Prisma**, organizada como un monorepo con pnpm.

---

## Tabla de contenido

- [Funcionalidades](#funcionalidades)
- [Arquitectura](#arquitectura)
- [Tecnologías](#tecnologías)
- [Requisitos](#requisitos)
- [Instalación y puesta en marcha](#instalación-y-puesta-en-marcha)
- [Variables de entorno](#variables-de-entorno)
- [Scripts disponibles](#scripts-disponibles)
- [Módulos de la API](#módulos-de-la-api)
- [Seguridad](#seguridad)
- [Pruebas](#pruebas)
- [Despliegue](#despliegue)
- [Convenciones](#convenciones)
- [Estado y hoja de ruta](#estado-y-hoja-de-ruta)

---

## Funcionalidades

- **Bot de Telegram (clientes):** catálogo de productos, presentaciones y sabores, carrito persistente, checkout con dirección de entrega y notificaciones de pedidos al equipo.
- **Panel administrativo web (equipo):** autenticación por sesión, resumen operativo, gestión de pedidos con validación de transiciones de estado, catálogo, inventario y clientes, con actualización en tiempo real mediante SSE.
- **API REST central:** autenticación JWT con sesiones revocables, control de acceso por rol (`ADMIN` / `STAFF`) y por secreto de servicio para el bot, documentación OpenAPI y streaming de eventos.
- **Capa de datos compartida:** esquema Prisma sobre PostgreSQL, migraciones versionadas y datos de catálogo, pedidos, usuarios y sesiones.

> **Estado actual:** plataforma funcional para demostración y uso controlado (bot + panel + API + sincronización en vivo de pedidos). Los pagos en línea y automatizaciones adicionales corresponden a fases posteriores. Consulte [Estado y hoja de ruta](#estado-y-hoja-de-ruta).

---

## Arquitectura

Monorepo gestionado con **pnpm workspaces** y TypeScript estricto compartido (`tsconfig.base.json`).

```
cafe-creencia/
├── apps/
│   ├── api/          # API REST (Node.js + Express + TypeScript)
│   ├── bot/          # Bot de Telegram (Telegraf + TypeScript)
│   └── web/          # Panel administrativo (React + Vite + Tailwind CSS)
├── packages/
│   └── database/     # Prisma: esquema, cliente y seed compartidos
├── docker/           # Inicialización de PostgreSQL local
├── docker-compose.yml
├── .env.example      # Plantilla de variables de entorno
├── vercel.json       # Despliegue del frontend
└── railway.json      # Despliegue de servicios en Railway
```

### Flujo de componentes

```
                       ┌────────────────────┐
                       │   Telegram (users)  │
                       └─────────┬──────────┘
                                 │
                                 ▼
                       ┌────────────────────┐        X-Bot-Api-Secret
                       │  apps/bot (Bot)    │ ────────────────────────┐
                       └────────────────────┘                         │
                                                                      ▼
┌────────────────────┐     HTTPS / mismo origen      ┌──────────────────────────┐
│  apps/web (Panel)  │ ────────────────────────────▶ │   apps/api (REST + SSE)  │
└─────────┬──────────┘   cookie cc_session + CSRF    └────────────┬─────────────┘
          │                                                       │ Prisma
          │◀──────────── eventos SSE /orders/stream ──────────────┤
          │        (recuperación vía GET /admin/orders)           ▼
          │                                            ┌──────────────────────┐
          └──── Navegador del administrador ──────────▶ │  PostgreSQL (Prisma) │
                                                        └──────────────────────┘
```

- **Un solo origen en producción:** el panel se sirve en Vercel y reenvía `/api/:path*` a la API en Railway, de modo que la cookie `HttpOnly` y las validaciones de `Origin` funcionen sin problemas de sitio cruzado.
- **Tiempo real:** la API emite eventos `order.created` / `order.updated` por SSE con heartbeat y revalidación de sesión cada 25 s; el panel reintenta con backoff exponencial y, al abrir o reconectar, sincroniza el estado completo con `GET /api/v1/admin/orders` para recuperar cambios perdidos durante la desconexión.

---

## Tecnologías

| Capa                | Tecnologías                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| Lenguaje            | TypeScript 5.9 (modo estricto), Node.js 24, ESM                                                                |
| Gestión de paquetes | pnpm 10 (workspaces)                                                                                           |
| API                 | Express 5, Zod, Pino / pino-http, Helmet, CORS, express-rate-limit, jsonwebtoken, bcryptjs, swagger-ui-express |
| Bot                 | Telegraf 4, Zod                                                                                                |
| Panel web           | React 19, Vite 8, Tailwind CSS 3, sileo (iconos/animación)                                                     |
| Datos               | PostgreSQL 17, Prisma 6.19 (`@prisma/client`, migraciones, seed)                                               |
| Pruebas             | Vitest 5, Supertest, `node:test` (frontend), Docker Compose para PostgreSQL de pruebas                         |
| Calidad             | ESLint 10, Prettier 3                                                                                          |
| Despliegue          | Vercel (frontend), Railway (API y bot), Docker Compose (desarrollo local)                                      |

---

## Requisitos

- **Node.js >= 24** (probado con v24.12.0)
- **pnpm >= 10** (probado con 10.33.0)
- **Git**
- **Docker y Docker Compose** para PostgreSQL local (o una instancia PostgreSQL accesible)

---

## Instalación y puesta en marcha

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd cafe-creencia
pnpm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env
```

Complete los valores en `.env` (nunca versionar este archivo). Para desarrollo local, los valores por defecto de `.env.example` ya apuntan a PostgreSQL en `localhost:5433`. Genere secretos propios para `JWT_SECRET`, `BOT_SERVICE_SECRET` / `BOT_API_SECRET` (deben coincidir) y credenciales del bot.

### 3. Levantar PostgreSQL

```bash
docker compose up -d
```

El contenedor crea la base de datos principal y la base de datos de pruebas (`POSTGRES_TEST_DB`).

### 4. Aplicar migraciones y datos iniciales

```bash
pnpm db:deploy
# Opcional: crea el usuario administrador indicado en SEED_ADMIN_*
pnpm db:seed
```

### 5. Ejecutar en desarrollo

En terminales separadas:

```bash
pnpm --filter @cafe-creencia/api dev   # API en http://localhost:3000
pnpm --filter @cafe-creencia/web dev   # Panel en http://localhost:5173
pnpm --filter @cafe-creencia/bot dev   # Bot de Telegram (requiere TELEGRAM_BOT_TOKEN)
```

O bien `pnpm dev` para iniciar todos los paquetes en paralelo.

Abra `http://localhost:5173` e inicie sesión con las credenciales del administrador. La documentación OpenAPI está disponible en `http://localhost:3000/docs` y `/openapi.json` fuera de producción.

---

## Variables de entorno

Plantilla completa en `.env.example`. Grupos principales:

| Grupo         | Variables clave                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| General       | `NODE_ENV`, `LOG_LEVEL`                                                                                         |
| API           | `API_PORT`, `API_HOST`, `API_PUBLIC_URL`, `CORS_ORIGINS`, `TRUST_PROXY`                                         |
| Base de datos | `POSTGRES_*`, `DATABASE_URL`, `TEST_DATABASE_URL`                                                               |
| Autenticación | `JWT_SECRET` (>= 32 caracteres), `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`                                         |
| Bot ↔ API     | `BOT_SERVICE_SECRET` y `BOT_API_SECRET` (idénticos), `DELIVERY_FEE_CENTS`                                       |
| Telegram      | `TELEGRAM_BOT_TOKEN`, `API_BASE_URL`, `BOT_API_TIMEOUT_MS`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_ADMIN_USER_IDS` |
| Panel         | `VITE_API_BASE_URL` (se incrusta en el bundle en tiempo de compilación)                                         |
| Seed local    | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`                                                    |

> `apps/web` y `packages/database` leen `.env` desde la raíz del monorepo. En producción se rechazan valores de ejemplo.

---

## Scripts disponibles

| Script                              | Descripción                                             |
| ----------------------------------- | ------------------------------------------------------- |
| `pnpm dev`                          | Ejecuta `dev` en todos los paquetes en paralelo         |
| `pnpm build`                        | Compila todos los paquetes                              |
| `pnpm lint` / `pnpm lint:fix`       | Verifica o corrige ESLint                               |
| `pnpm typecheck`                    | Verificación de tipos en todos los paquetes             |
| `pnpm test`                         | Ejecuta las suites de pruebas (API, bot y panel)        |
| `pnpm format` / `pnpm format:check` | Aplica o verifica formato Prettier                      |
| `pnpm clean`                        | Elimina artefactos de compilación                       |
| `pnpm db:generate`                  | Genera el cliente de Prisma                             |
| `pnpm db:migrate`                   | Crea y aplica una migración en desarrollo               |
| `pnpm db:deploy`                    | Aplica migraciones pendientes (`prisma migrate deploy`) |
| `pnpm db:seed`                      | Carga datos iniciales de desarrollo                     |
| `pnpm db:studio`                    | Abre Prisma Studio                                      |
| `pnpm db:reset`                     | Reinicia la base de datos (solo desarrollo)             |

---

## Módulos de la API

- **Autenticación (`/api/v1/auth`):** login, logout, cambio de contraseña y sesión actual. Sesiones revocables almacenadas en `Session`, cookie `cc_session` `HttpOnly`, `SameSite=Strict`, `Path=/api/v1` (`Secure` en producción).
- **Catálogo público:** productos, presentaciones y sabores activos para el bot.
- **Bot (`/api/v1/bot`):** carrito persistente, creación de pedidos y notificaciones, protegido por secreto de servicio.
- **Administración (`/api/v1/admin`):** resumen, pedidos (listado, detalle, cambio de estado validado), catálogo, inventario, clientes y streaming SSE `/admin/orders/stream`. Requiere rol `ADMIN` o `STAFF`.
- **Salud:** `/health` y `/health/ready`.

El panel usa rutas por hash (`#/dashboard`, `#/orders`, `#/products`, `#/flavors`, `#/presentations`, `#/inventory`, `#/customers`).

---

## Seguridad

- **Sesiones revocables:** cada login crea una `Session`; las peticiones autenticadas validan existencia, expiración, revocación y usuario activo. El logout revoca la sesión; el cambio de contraseña revoca todas y emite una nueva. El SSE se cierra al revocar la sesión.
- **Sin JWT en el navegador:** el token vive únicamente en la cookie `HttpOnly`; nunca en `localStorage`, `sessionStorage`, `IndexedDB` ni como `Authorization: Bearer`.
- **CSRF y Origin:** las mutaciones autenticadas exigen `Origin` incluido en `CORS_ORIGINS` y `X-CSRF-Token` (token mantenido solo en memoria). `Origin` ausente o no listado → `403 ORIGIN_NOT_ALLOWED`; token inválido → `403 CSRF_INVALID`.
- **CSP:** `apps/web/vite.config.ts` inyecta una meta `Content-Security-Policy` solo en el build de producción; el hosting debe enviar además `Content-Security-Policy: frame-ancestors 'none'` y cabeceras como `X-Content-Type-Options: nosniff`. `vercel.json` ya declara estas cabeceras.
- **Errores y logs:** las colisiones `P2002` responden `409 UNIQUE_CONSTRAINT` con mensaje genérico; los `404` no reflejan método, ruta ni query; los errores no manejados se registran sin `stack` ni mensaje original.
- **HTTPS y mismo sitio:** en producción la cookie `Secure` exige HTTPS y `SameSite=Strict` exige panel y API bajo el mismo sitio (mismo origen o dominio registrable).

---

## Pruebas

```bash
pnpm test
```

- **API (`apps/api`):** Vitest + Supertest con PostgreSQL de pruebas vía `TEST_DATABASE_URL`; incluye integración de autenticación, pedidos, rate limiting y streams SSE.
- **Bot (`apps/bot`):** Vitest con pruebas unitarias y de integración.
- **Panel (`apps/web`):** `node:test` sobre la lógica pura de sincronización, sin dependencias DOM adicionales.

La base de datos de pruebas se aprovisiona automáticamente con `docker compose up -d` y `pnpm db:deploy`.

---

## Despliegue

### Frontend en Vercel + servicios en Railway (mismo origen)

- **`vercel.json`** declara instalación con lockfile, build de `apps/web`, publicación de `apps/web/dist` y cabeceras HTTP de seguridad. Defina `VITE_API_BASE_URL` con la URL pública de Vercel **antes de compilar** (Vite la incrusta en el bundle y la usa para la CSP).
- **Rewrite en el panel de Vercel:** redirija `/api/:path*` a la URL de la API en Railway (`vercel.json` no admite variables de entorno en `destination`). `CORS_ORIGINS` de la API debe incluir exactamente el origen de Vercel.
- **`railway.json`** declara el build compartido (instalación, `prisma generate` y compilación del workspace). Cada servicio define su arranque: API `pnpm --filter @cafe-creencia/api start`, bot `pnpm --filter @cafe-creencia/bot start`. La API escucha `API_PORT` o `PORT` en `API_HOST` (`0.0.0.0`).
- **Base de datos y secretos:** aprovisionar PostgreSQL, aplicar `prisma migrate deploy`, configurar `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `BOT_SERVICE_SECRET` en la API y `BOT_API_SECRET`, `TELEGRAM_BOT_TOKEN`, `API_BASE_URL`, `TELEGRAM_ADMIN_CHAT_ID` en el bot.
- **Proxy y SSE:** dejar `TRUST_PROXY` vacío salvo que se conozcan los CIDR exactos de los proxies. El timeout de solicitud proxy de Vercel (120 s) requiere una prueba real para confirmar la permanencia del SSE de 30 minutos a través del rewrite.

### Rate limiting y flujo SSE

- `TRUST_PROXY` vacío por defecto; si hay proxy inverso, listar solo IP/CIDR exactos propios (sin `true`, presets ni `/0`).
- Límites en memoria con `express-rate-limit` (`MemoryStore`): una única instancia; para varias réplicas se requiere almacén compartido. Las respuestas `429` incluyen `Retry-After` y cabeceras `RateLimit` / `RateLimit-Policy`. Detalle en `apps/api/src/lib/rate-limit.ts`.
- `GET /api/v1/admin/orders/stream`: máximo 3 conexiones por usuario y 100 por instancia, duración máxima de 30 min, heartbeat y revalidación de sesión cada 25 s, buffer acotado a 256 KiB y cierre si el cliente no drena en 5 s. Devuelve `429 SSE_CONNECTION_LIMIT` (`Retry-After: 10`) y `503 SSE_UNAVAILABLE` (`Retry-After: 30`) durante el apagado. El panel reintenta con backoff exponencial de 3 s a 60 s respetando `Retry-After`, salvo en `401`, y sincroniza pedidos por HTTP al abrir o reconectar.

---

## Convenciones

- TypeScript estricto (`tsconfig.base.json`).
- Sin secretos en el código: usar variables de entorno y `.env.example` como plantilla.
- Cambios pequeños y trazables; verificar con `pnpm lint`, `pnpm typecheck` y `pnpm test` antes de integrar.

---

## Estado y hoja de ruta

| Fase | Contenido                                                          | Estado      |
| ---- | ------------------------------------------------------------------ | ----------- |
| 1    | Inicialización y estructura del monorepo                           | Completada  |
| 2    | Base de datos, API y autenticación                                 | Completada  |
| 3    | Bot de Telegram informativo                                        | Completada  |
| 4    | Carrito persistente, pedidos y notificaciones                      | Completada  |
| 5    | Panel administrativo web                                           | Completada  |
| 6–9  | Seguridad, sesiones, rate limiting, proxy y despliegue declarativo | Completadas |
| 10   | Evaluación de viabilidad de SSE y sincronización tras reconexión   | Completada  |

**Pendiente para producción:** pagos en línea, automatizaciones adicionales y pruebas reales de despliegue (rewrite/caché de Vercel, cookies `Secure` y permanencia del SSE a través del proxy).
