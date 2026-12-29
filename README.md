# SIGOL · DIANA

Sistema de gestión operativa. El frontend Vite/React, el API Node/Express/tRPC y Metabase quedan separados para el despliegue.

- Frontend: Cloudflare (Pages o static assets).
- Backend: Railway.
- Reportes: Metabase en Oracle Cloud. No se empaqueta dentro del frontend ni del API.

El inicio de sesión sigue usando **Nombre del colaborador**, **Código de trabajador** y el botón de Google.

## Inicio local separado

1. Copia `.env.example` como `.env` y completa solo los valores locales. No subas `.env`.
2. `pnpm install`
3. `pnpm db:generate`
4. Terminal 1, API: `pnpm dev:api` (puerto `PORT`, por defecto 3001)
5. Terminal 2, frontend: `pnpm dev:web` (puerto `WEB_PORT`, por defecto 5173)

`JWT_SECRET` debe tener al menos 32 caracteres. `FRONTEND_ORIGIN` debe listar el origen del frontend. `VITE_API_BASE_URL` apunta al API; si queda vacío, Vite reenvía `/api` al backend local.

## Prisma

- `pnpm db:generate`
- `pnpm db:push`
- `pnpm db:migrate`

`DATABASE_URL` y `DIRECT_URL` viven solo en el backend. Metabase usa su propia conexión de solo lectura.

## Reportes

La pantalla Reportes abre Metabase. Asistencia incrusta el tablero cuando el API tiene `METABASE_URL`, `METABASE_EMBEDDING_SECRET` y `METABASE_DASHBOARD_ASISTENCIA_ID`. El secreto no se expone al navegador. Las consultas base, con los mismos encabezados y orden de columnas, están en `metabase/reportes-sigol.sql`.

## Despliegue

Esta rama prepara el split. No publica Cloudflare, Railway ni Oracle Cloud. Los nombres de variables y el orden de publicación están en la nota de despliegue del proyecto.

No subas secretos al repositorio.
