import Link from "next/link";
import { ArrowLeft, Layers, Palette } from "lucide-react";
import { AdminHealthPanel } from "@/components/AdminHealthPanel";
import { AdminWorkspace } from "@/components/AdminWorkspace";
import { Navbar } from "@/components/Navbar";

export default function AdminPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6A63] hover:text-[#171614]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a la galería
            </Link>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#171614]">
              Panel Administrativo · ArtVault
            </h1>
            <p className="mt-1 text-sm text-[#57534E]">
              Monitoreo de infraestructura, gestión CRUD en MongoDB Atlas y
              subida de imágenes a Supabase Storage.
            </p>
          </div>
        </div>

        {/* Estado de conexión con MongoDB Atlas y Supabase */}
        <AdminHealthPanel />

        {/* Gestores sincronizados: MongoDB Atlas, Supabase PostgreSQL y Detalle Integrado */}
        <AdminWorkspace />

        {/* Resumen de Arquitectura en Capas */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#8C5828]">
              <Layers className="h-4 w-4" />
              <span>Arquitectura de Datos</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#171614]">
              Colecciones y Almacenamiento
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-[#44403C]">
              <li className="rounded-lg bg-[#FAF8F5] p-3">
                <code className="font-mono font-semibold text-[#171614]">
                  artworks (MongoDB Atlas)
                </code>
                <p className="mt-1 text-[#6E6A63]">
                  CRUD completo con validación de ObjectId, precios positivos,
                  etiquetas y atributos flexibles por obra.
                </p>
              </li>
              <li className="rounded-lg bg-[#FAF8F5] p-3">
                <code className="font-mono font-semibold text-[#171614]">
                  artwork_notes (MongoDB Atlas)
                </code>
                <p className="mt-1 text-[#6E6A63]">
                  Notas creativas, consultas y reseñas vinculadas por{" "}
                  <code className="font-mono">artworkId</code>, con limpieza en
                  cascada al eliminar la obra.
                </p>
              </li>
              <li className="rounded-lg bg-[#FAF8F5] p-3">
                <code className="font-mono font-semibold text-[#171614]">
                  POST /api/upload (Supabase Storage)
                </code>
                <p className="mt-1 text-[#6E6A63]">
                  Subida segura desde el servidor al bucket{" "}
                  <code className="font-mono">paintings</code> usando{" "}
                  <code className="font-mono">getSupabaseAdminClient()</code>.
                </p>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E5E0D8] bg-white p-6">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#8C5828]">
              <Palette className="h-4 w-4" />
              <span>Endpoints Disponibles</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#171614]">
              API REST de ArtVault
            </h2>
            <ul className="mt-4 space-y-2 font-mono text-xs text-[#44403C]">
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, POST /api/artworks
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, PATCH, DELETE /api/artworks/[id]
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, POST /api/artwork-notes
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, PATCH, DELETE /api/artwork-notes/[id]
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                POST /api/upload
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, POST /api/clients · GET, PATCH, DELETE /api/clients/[id]
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET, POST /api/orders · GET, PATCH, DELETE /api/orders/[id]
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET /api/integrated-orders
              </li>
              <li className="rounded-lg bg-[#FAF8F5] px-3 py-2">
                GET /api/health
              </li>
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
