# Logistics Control

Sistema React, Express y tRPC para control operativo de logística. Prisma administra PostgreSQL/NeonDB y Dexie conserva la cola de captura offline en el navegador.

## Inicio local

1. Copia `.env.example` como `.env` y configura `DATABASE_URL`, `DIRECT_URL` y `JWT_SECRET`.
2. Instala dependencias con `pnpm install`.
3. Genera el cliente y sincroniza el esquema: `pnpm db:generate` y `pnpm db:push`.
4. Inicia con `pnpm dev`.

`JWT_SECRET` debe tener al menos 32 caracteres. `SESSION_TTL_HOURS` controla la duración de las sesiones (12 horas por defecto). La autenticación usa las cuentas locales guardadas en Prisma; no requiere OAuth de plataforma.

## Cuentas de prueba

Las cuentas visibles como accesos rápidos se pueden insertar de forma idempotente:

```sh
pnpm db:seed:test-users -- admin auditor employee
```

Elige una o más: `admin`, `auditor`, `employee`. Las filas existentes se conservan sin cambios.

## IA y almacenamiento offline

Configura `AI_PROVIDER` como `gemini`, `openai`, `anthropic` o `custom`, y agrega la clave correspondiente. Las claves permanecen en el backend.

Dexie almacena la cola offline de asistencia y la caché por usuario. Al recuperar conexión, las capturas pendientes se envían al endpoint de sincronización.

## Prisma

- `pnpm db:generate`: genera el cliente desde `prisma/schema.prisma`.
- `pnpm db:push`: sincroniza el esquema durante el desarrollo.
- `pnpm db:migrate`: aplica migraciones versionadas.

No subas `.env` ni credenciales al repositorio.

## Despliegue en Cloudflare Workers

El frontend se publica como Static Assets y el API Express/tRPC corre en un Worker con `nodejs_compat`. Prisma utiliza el adaptador de Neon.

`keep_vars` conserva las variables de ejecución configuradas en el panel de Cloudflare al desplegar con Wrangler. Las variables declaradas en `wrangler.jsonc` siguen tomando los valores del archivo.

Para Workers Builds, usa `pnpm build:static && pnpm db:generate` como comando de compilación y `pnpm exec wrangler deploy` como comando de despliegue. Las variables de compilación y las de ejecución del Worker se administran por separado.

La generación de Prisma y `pnpm cf:deploy` no aplican migraciones a Neon. Antes de publicar una versión que cambie el esquema, la base de producción debe estar actualizada con las migraciones correspondientes.

1. Copia `.dev.vars.example` a `.dev.vars` y completa los valores locales. Para `cf:dev`, usa una base Neon de pruebas en `.dev.vars`; Wrangler también lee `.env` localmente. No subas `.dev.vars`.
2. Valida el paquete y las rutas del Worker con `pnpm cf:check`.
3. Prueba localmente con `pnpm cf:dev`.
4. En Cloudflare, autentica Wrangler y guarda los secretos de producción:

   ```sh
   pnpm exec wrangler login
   pnpm exec wrangler secret put DATABASE_URL
   pnpm exec wrangler secret put JWT_SECRET
   pnpm exec wrangler secret put GOOGLE_CLIENT_ID
   pnpm exec wrangler secret put GEMINI_API_KEY
   ```

   `GEMINI_API_KEY` es opcional si no activarás Analista IA. Agrega `MAPS_BROWSER_KEY` como variable pública si necesitas mapas.
5. Ejecuta `pnpm cf:deploy` cuando estés listo para publicar.

El valor de `DATABASE_URL` debe ser la cadena de conexión de Neon. `DIRECT_URL` sigue utilizándose localmente por Prisma Migrate; no es necesario para las consultas del Worker. Las migraciones de producción se aplican por separado con `pnpm db:migrate` antes de publicar cambios de esquema. En la configuración OAuth de Google, agrega el dominio de Cloudflare como origen JavaScript autorizado.
