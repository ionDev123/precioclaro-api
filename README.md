# Precio Claro API

Backend independiente construido con NestJS, Prisma y PostgreSQL. Este proyecto es el único responsable de autenticación, sesiones, validación y persistencia de datos.

## Requisitos

- Node.js 24 o superior.
- pnpm.
- Docker Engine + Compose (para PostgreSQL local), o PostgreSQL administrado.

## Desarrollo local

1. Copia las variables locales y instala dependencias/Prisma Client:

   ```bash
   cp .env.example .env
   pnpm install
   pnpm prisma:generate
   ```

2. Edita `.env` y sustituye los valores locales. Define `POSTGRES_PASSWORD`, `APP_ORIGIN=http://localhost:5173`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` (12 o más caracteres). No compartas ni subas `.env`.
3. Inicia PostgreSQL. Para desarrollo local, ejecuta desde esta carpeta:

   ```bash
   POSTGRES_PASSWORD='una-clave-local-distinta' docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
   ```

4. Define `DATABASE_URL` con la misma clave local y aplica la migración:

   ```bash
   DATABASE_URL='postgresql://precioclaro:una-clave-local-distinta@localhost:5432/precioclaro?schema=public' pnpm prisma:migrate:deploy
   ```

5. Inicia la API:

   ```bash
   pnpm start:dev
   ```

La API escucha en `http://127.0.0.1:3001` por defecto. El frontend se ejecuta por separado desde `../precioclaro-web` con `pnpm dev` y usa el proxy `/api`.

### Importar el catálogo inicial proporcionado

El importador `prisma/import-user-products.cjs` incluye los 45 productos sin imágenes, calcula el margen y crea las categorías/proveedores faltantes con contacto pendiente. Por seguridad, la primera ejecución es solo una vista previa; no modifica la base:

```bash
node prisma/import-user-products.cjs
```

Después de revisar los conteos de productos duplicados y catálogos faltantes, aplica la carga con:

```bash
node prisma/import-user-products.cjs --apply
```

En Render, abre el Shell del servicio API después de que se despliegue una imagen que incluya el importador, ejecuta primero `node prisma/import-user-products.cjs` y revisa el resumen; luego ejecuta `node prisma/import-user-products.cjs --apply` para escribir.

El proceso es idempotente: productos con código ya existente (o mismo nombre/proveedor si no tienen código) se omiten. Los registros nuevos se crean sin imagen. Los proveedores nuevos reciben teléfono/dirección pendientes y un email de dominio reservado `.invalid` para que se completen después. Como el texto original no delimita con certeza stock y stock mínimo, los productos se crean con ambas cantidades en `0` y estado de stock bajo hasta que se carguen existencias reales. La aplicación inicializa/incrementa la revisión de `AppState` para que sesiones web antiguas detecten el cambio, y registra un evento de auditoría cuando hubo altas. Revísalos en la interfaz antes de operar inventario.

Para levantar una demostración integrada con Docker Compose (PostgreSQL, migración, API, Mailpit y frontend), define variables locales propias y ejecuta:

```bash
POSTGRES_PASSWORD='clave-local' APP_ORIGIN='https://placeholder.example' \
ADMIN_EMAIL='admin@example.test' ADMIN_PASSWORD='Clave-local-fuerte-2026!' \
SMTP_HOST='smtp.example.test' MAIL_FROM='Precio Claro <noreply@example.test>' \
   docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile deployment up --build
```

Abre `http://localhost:8080`; la bandeja local de correo está en `http://localhost:8025`. No uses esas credenciales de ejemplo en producción.

## Endpoints

| Método | Ruta | Acceso |
| --- | --- | --- |
| `GET` | `/api/health` | Público, comprueba PostgreSQL. |
| `GET` | `/api/auth/session` | Cookie de sesión opcional. |
| `POST` | `/api/auth/login` | Público, requiere origen permitido y credenciales. |
| `POST` | `/api/auth/logout` | Origen permitido. |
| `GET` | `/api/data` | Sesión autenticada. |
| `PUT` | `/api/data` | Sesión, origen permitido y cabecera `If-Match`. |

La referencia OpenAPI interactiva está en `/api/docs`; el documento JSON se publica en `/api/docs-json` y YAML en `/api/docs-yaml`.

La imagen runtime del API ejecuta `pnpm prisma:migrate:deploy` antes de iniciar Nest por defecto (`RUN_MIGRATIONS_ON_START=true`). Esto permite que un deploy Docker de Render aplique las migraciones incluidas antes de atender rutas que dependen del nuevo esquema. Si el entorno ya ejecuta migraciones con un Job separado, define `RUN_MIGRATIONS_ON_START=false` para no duplicar ese paso; Compose y Kubernetes ya lo hacen.

### Autenticación y recuperación móvil

- `GET /api/auth/captcha` y `GET /api/auth/mobile/captcha` generan retos aritméticos persistidos, de un solo uso y con caducidad de cinco minutos.
- `POST /api/auth/login` y `POST /api/auth/mobile/login` requieren `email`, `password`, `captchaToken` y `captchaAnswer`.
- La cuenta queda bloqueada temporalmente durante 15 minutos después de tres contraseñas incorrectas consecutivas. Un login exitoso o un cambio de contraseña reinicia el contador.
- Para nuevos usuarios, el API exige al menos fortaleza intermedia; almacena contraseñas con `scrypt`, nunca de forma reversible.
- Recuperación web: `POST /api/auth/password/request-reset` y `POST /api/auth/password/complete`.
- Recuperación móvil: `POST /api/auth/mobile/password/request-reset` y `POST /api/auth/mobile/password/complete`. Estas rutas no usan cookie/origen de navegador; la finalización requiere el token de un solo uso del correo.
- La auditoría de autenticación registra evento, usuario, fecha, IP y User-Agent cuando el proxy los proporciona. Configura correctamente `trust proxy` solo si hay exactamente el proxy esperado entre cliente y Nest.

El CAPTCHA aritmético es una defensa básica para un prototipo académico, no sustituye un proveedor anti-bot como Cloudflare Turnstile para un servicio público expuesto.

## Cuenta propietaria

La primera cuenta se crea al iniciar si no hay usuarios. `ADMIN_EMAIL` y `ADMIN_PASSWORD` deben venir de variables/secretos del entorno; no se registra una cuenta pública. En desarrollo, si se omiten, se crea `admin@localhost.test` con una contraseña aleatoria que se imprime una vez en la salida de Nest.

Para crear o rotar una cuenta propietaria en una base existente, inyecta `DATABASE_URL`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` desde el gestor de secretos y ejecuta:

```bash
pnpm admin:set-password
```

La operación invalida las sesiones anteriores de esa cuenta.

## Producción

1. Provisiona PostgreSQL administrado o usa el servicio Postgres de Compose con volumen persistente.
2. Configura secretos fuertes en el gestor de secretos: `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_ORIGIN` y `SESSION_TTL_HOURS`.
3. Compila (`pnpm prisma:generate && pnpm build`) y despliega la imagen/artefacto.
4. Aplica migraciones con `pnpm prisma:migrate:deploy` antes de iniciar réplicas.
5. Ejecuta Nest detrás de un reverse proxy TLS; deja PostgreSQL sin puerto público y el puerto API limitado a localhost/red privada. Configura headers de seguridad y CSP también en el host del frontend.
6. Configura copias de seguridad y verifica restauraciones; observa logs, métricas, errores y recursos de PostgreSQL.

La API aplica DTOs estrictos, hashing scrypt, cookie `HttpOnly`/`SameSite=Strict` (y `Secure` en producción), validación de origen en mutaciones, rate limiting, headers de seguridad, CAPTCHA, bloqueo temporal por fallos de contraseña y control de concurrencia por revisión. `If-Match` evita que una sesión obsoleta reemplace cambios más recientes.

## Validación

```bash
pnpm prisma:generate
pnpm build
pnpm test
```

Antes de la primera salida real a producción todavía hay que completar y operar políticas de recuperación de cuenta, roles/permisos por recurso, aislamiento por tienda si habrá varios negocios, auditoría de negocio y estrategia de respaldo/restauración probada. El endpoint de datos preserva por ahora el contrato agregado actual del prototipo; para mayor escala conviene migrar a operaciones específicas por recurso.
