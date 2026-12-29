# Bot de Telegram - Cafe Creencia

Bot construido con **Telegraf + TypeScript** que consume la API REST de Cafe Creencia para mostrar catalogo, sabores, presentaciones y precios en COP, y para gestionar carrito, checkout y pedidos del cliente.

El bot **no** procesa pagos ni accede directamente a PostgreSQL: toda la logica de negocio vive en la API. Los pedidos se notifican al administrador mediante un outbox en la API.

## Requisitos

- Node.js >= 20 (probado con 24.12.0).
- pnpm >= 10.
- API REST de Cafe Creencia disponible.
- Token de bot entregado por [@BotFather](https://t.me/BotFather).

## Configuracion

Variables de entorno relevantes (definidas en el `.env` de la raiz o en el entorno del proceso):

| Variable                 | Obligatoria | Valor por defecto       | Descripcion                                  |
| ------------------------ | ----------- | ----------------------- | -------------------------------------------- |
| `TELEGRAM_BOT_TOKEN`     | Si          | -                       | Token del bot de Telegram.                   |
| `BOT_API_SECRET`         | Si          | -                       | Secreto compartido con `BOT_SERVICE_SECRET`. |
| `API_BASE_URL`           | No          | `http://localhost:3000` | URL base de la API REST (sin barra final).   |
| `BOT_API_TIMEOUT_MS`     | No          | `8000`                  | Timeout de las consultas a la API, en ms.    |
| `LOG_LEVEL`              | No          | `info`                  | Nivel de logs (`fatal` a `silent`).          |
| `TELEGRAM_ADMIN_CHAT_ID` | No          | vacio                   | Chat que recibe notificaciones de pedidos.   |

El bot carga primero `<raiz>/.env` y luego `apps/bot/.env`; las variables del proceso tienen prioridad.

## Ejecucion

Desde la raiz del monorepositorio:

```bash
# Requiere la API disponible y TELEGRAM_BOT_TOKEN configurado
pnpm --filter @cafe-creencia/bot dev
```

En produccion:

```bash
pnpm --filter @cafe-creencia/bot build
pnpm --filter @cafe-creencia/bot start
```

El bot usa **long polling** (`bot.launch`), no webhooks, y registra los comandos `/start`, `/menu`, `/help`, `/carrito`, `/pedidos` y `/cancelar` al iniciar.

## Funcionalidades

- `/start`: mensaje de bienvenida, menu principal y registro idempotente del cliente.
- `/menu`: menu principal.
- `/help`: ayuda y alcance actual.
- `/carrito`: ver y modificar el carrito persistente.
- `/pedidos`: consultar pedidos propios con detalle.
- `/cancelar`: cancelar el checkout en curso.
- Catalogo de productos paginado (5 por pagina) con precio desde, rango de precios y variantes.
- Detalle de producto con imagen, descripcion, precio y botones para agregar variantes al carrito.
- Sabores paginados (8 por pagina) con detalle de productos que los ofrecen.
- Presentaciones paginadas (8 por pagina) con detalle de variantes.
- Precios paginados (5 por pagina) con presentacion, peso, disponibilidad y precio en COP.
- Checkout con recogida en tienda o entrega a domicilio cuando la API tiene costo de envio configurado.
- Pedido idempotente: el resumen conserva una clave para evitar duplicados por doble pulsacion.
- Notificaciones de pedidos al administrador mediante worker de outbox; si falta `TELEGRAM_ADMIN_CHAT_ID`, quedan pendientes.

## API consumida

Catalogo publico:

- `GET /api/v1/catalog/products`
- `GET /api/v1/catalog/products/:id`
- `GET /api/v1/catalog/flavors`
- `GET /api/v1/catalog/presentations`
- `GET /api/v1/catalog/variants`

API interna autenticada con `x-bot-service-secret`:

- `POST /api/v1/bot/customers/identify`
- `GET|DELETE /api/v1/bot/cart`
- `POST /api/v1/bot/cart/items`
- `POST /api/v1/bot/cart/items/:variantId/change`
- `DELETE /api/v1/bot/cart/items/:variantId`
- `GET|POST /api/v1/bot/orders`
- `GET /api/v1/bot/orders/:id`
- `POST /api/v1/bot/notifications/claim`
- `POST /api/v1/bot/notifications/:id`

Las respuestas se validan con Zod. Los precios se muestran como enteros en centavos formateados a COP (`$ 1.850 COP`). El stock se interpreta como: `null` disponible, `0` agotado, `> 0` disponible con unidades.

## Pruebas

```bash
pnpm --filter @cafe-creencia/bot typecheck
pnpm --filter @cafe-creencia/bot lint
pnpm --filter @cafe-creencia/bot test
```

Las pruebas unitarias y de integracion usan mocks; no requieren API ni Telegram reales. Para una prueba de humo opcional contra una API real:

```bash
BOT_LIVE_API_URL=http://127.0.0.1:3000 pnpm --filter @cafe-creencia/bot test:live
```

En PowerShell:

```powershell
$env:BOT_LIVE_API_URL="http://127.0.0.1:3000"; pnpm --filter @cafe-creencia/bot test:live
```

La prueba live se omite automaticamente si `BOT_LIVE_API_URL` no esta definido.

## Limitaciones conocidas

- Los clientes se identifican mediante `POST /api/v1/bot/customers/identify`; el bot no accede directamente a la base de datos.
- No hay pagos ni panel administrativo dentro del bot.
- Las notificaciones requieren `TELEGRAM_ADMIN_CHAT_ID`; sin el, los pedidos se crean y las notificaciones quedan pendientes para reintento.
- El checkout mantiene estado en memoria con TTL de 15 minutos; un reinicio del bot cancela checkouts en curso, no pedidos ya creados.
- No se usa cache: cada consulta va a la API para mantener precios y disponibilidad frescos.
- Con `TELEGRAM_BOT_TOKEN` vacio el proceso termina con un error de configuracion claro; el polling real no puede verificarse sin un token valido.
- El arranque depende de que la API y PostgreSQL esten disponibles; si la API falla, el bot muestra un mensaje de error controlado.

## Estructura

```text
apps/bot/
  src/
    config/        # entorno y constantes
    bot/           # comandos, handlers, vistas y teclados
    services/      # cliente HTTP, catalogo e identidad de Telegram
    utils/         # formato, errores, callbacks y logging
  tests/           # unitarias, integracion y live opcional
```
