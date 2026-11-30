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

## Endpoints

| Método | Ruta | Acceso |
| --- | --- | --- |
| `GET` | `/api/health` | Público, comprueba PostgreSQL. |
| `GET` | `/api/auth/session` | Cookie de sesión opcional. |
| `POST` | `/api/auth/login` | Público, requiere origen permitido y credenciales. |
| `POST` | `/api/auth/logout` | Origen permitido. |
| `GET` | `/api/data` | Sesión autenticada. |
| `PUT` | `/api/data` | Sesión, origen permitido y cabecera `If-Match`. |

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

La API aplica DTOs estrictos, hashing scrypt, cookie `HttpOnly`/`SameSite=Strict` (y `Secure` en producción), validación de origen en mutaciones, rate limiting, headers de seguridad y control de concurrencia por revisión. `If-Match` evita que una sesión obsoleta reemplace cambios más recientes.

## Validación

```bash
pnpm prisma:generate
pnpm build
pnpm test
```

Antes de la primera salida real a producción todavía hay que completar y operar políticas de recuperación de cuenta, roles/permisos por recurso, aislamiento por tienda si habrá varios negocios, auditoría de negocio y estrategia de respaldo/restauración probada. El endpoint de datos preserva por ahora el contrato agregado actual del prototipo; para mayor escala conviene migrar a operaciones específicas por recurso.
