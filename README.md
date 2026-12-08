# ArtVault — Galería y Tienda de Pinturas Originales

**ArtVault** es una aplicación web full-stack construida con **Next.js (App Router)**, **TypeScript** y **Tailwind CSS**, optimizada para despliegue serverless en **Vercel**, que combina **MongoDB Atlas (NoSQL)** y **Supabase (PostgreSQL + Storage)** en un mismo flujo de galería y gestión administrativa.

## Arquitectura e Integración de Bases de Datos

- **MongoDB Atlas (`src/services/mongoService.ts`)**:
  - Conexión serverless con caché global de `MongoClient` en `globalThis.__artvaultMongoCache` para evitar conexiones duplicadas en Vercel y HMR.
  - Colección `artworks`: catálogo flexible de pinturas originales (`title`, `artist`, `description`, `price`, `available`, `technique`, `dimensions`, `imageUrl`, `tags` y atributos variables por obra).
  - Colección `artwork_notes`: notas creativas, consultas y reseñas vinculadas por `artworkId` (con limpieza en cascada al eliminar una obra).
- **Supabase (`src/services/supabaseService.ts`)**:
  - **PostgreSQL** (`supabase/schema.sql`): tablas relacionales `clients` y `orders` (llave foránea `client_id` con `ON DELETE CASCADE`).
  - **Storage**: subida de imágenes de pinturas desde el servidor al bucket público `paintings` mediante `POST /api/upload`.
- **Integración Cruzada (`src/services/crossSyncService.ts`)**:
  - Al crear un pedido en `orders` (Supabase), la obra correspondiente en `artworks` (MongoDB Atlas) se marca automáticamente como `available: false`.
  - Si un pedido se cancela (`status: "cancelled"`) o se elimina, se restaura `available: true` en MongoDB Atlas siempre que no existan otros pedidos activos para esa obra.
  - Vista de **Detalle Integrado** (`/admin` y `GET /api/integrated-orders`) que cruza y filtra datos de ambas bases en tiempo real.
- **Seguridad del Panel Administrativo (`src/lib/adminAuth.ts`)**:
  - Sesión ligera basada en cookie `HttpOnly`, `SameSite=Lax` firmada con HMAC-SHA256 y comparación segura con `crypto.timingSafeEqual`.
  - Todas las operaciones de escritura (`POST`, `PATCH`, `DELETE`) en `/api/upload`, `/api/artworks`, `/api/artwork-notes`, `/api/clients` y `/api/orders` requieren sesión administrativa (`401` si no está autenticado), manteniendo las consultas públicas de la galería accesibles.

## Variables de Entorno

Copia `.env.example` como `.env.local` y completa tus credenciales (nunca subas `.env.local` al repositorio; está ignorado en `.gitignore`):

```env
# MongoDB Atlas
MONGODB_URI=
MONGODB_DB=

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Panel Administrativo (solo servidor, nunca usar NEXT_PUBLIC_)
ADMIN_USER=
ADMIN_PASS=
ADMIN_SESSION_SECRET=
```

### Configuración en Vercel

En **Project Settings → Environment Variables** de Vercel, agrega las mismas claves para `Production`, `Preview` y `Development`. Asegúrate de que `SUPABASE_SERVICE_ROLE_KEY`, `MONGODB_URI`, `ADMIN_USER`, `ADMIN_PASS` y `ADMIN_SESSION_SECRET` no tengan prefijo `NEXT_PUBLIC_`.

## Inicialización de Supabase

1. Abre el **SQL Editor** de tu proyecto en Supabase y ejecuta el script idempotente [`supabase/schema.sql`](./supabase/schema.sql).
2. En **Storage**, crea un bucket llamado `paintings` (público para lectura de imágenes de obras).

## Ejecución y Validación Local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` para la galería pública, `http://localhost:3000/admin` para el panel administrativo y `http://localhost:3000/api/health` para verificar el estado de conexión con MongoDB Atlas y Supabase.

### Comandos de verificación

```bash
npx tsc --noEmit
npm run lint
npx next build --webpack
```
