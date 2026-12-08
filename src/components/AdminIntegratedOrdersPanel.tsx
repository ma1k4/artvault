"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Database,
  HardDrive,
  Link2,
  MessageSquare,
  RefreshCw,
  Search,
} from "lucide-react";
import { ArtworkLightbox } from "@/components/ArtworkLightbox";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import { formatMXN } from "@/lib/currency";
import type { Artwork } from "@/types/artwork";
import type { IntegratedOrderItem, OrderStatus } from "@/types/commerce";

interface AdminIntegratedOrdersPanelProps {
  refreshTrigger?: number;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Pendiente",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  paid: {
    label: "Pagado",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  shipped: {
    label: "Enviado",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
  cancelled: {
    label: "Cancelado",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-600",
  },
};

export function AdminIntegratedOrdersPanel({
  refreshTrigger = 0,
}: AdminIntegratedOrdersPanelProps) {
  const [items, setItems] = useState<IntegratedOrderItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [queryText, setQueryText] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [techniqueFilter, setTechniqueFilter] = useState<string>("all");
  const [lightboxArtwork, setLightboxArtwork] = useState<Artwork | null>(null);

  const fetchIntegratedData = useCallback(async () => {
    const params = new URLSearchParams();
    if (queryText.trim()) params.set("q", queryText.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (techniqueFilter !== "all") params.set("technique", techniqueFilter);

    const res = await fetch(`/api/integrated-orders?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data?.error || "No se pudo obtener el detalle integrado."
      );
    }

    return {
      items: (data.items ?? []) as IntegratedOrderItem[],
      warnings: (data.warnings ?? []) as string[],
    };
  }, [queryText, statusFilter, techniqueFilter]);

  useEffect(() => {
    let active = true;
    fetchIntegratedData()
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setWarnings(result.warnings);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Error al cargar la vista integrada."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchIntegratedData, refreshTrigger]);

  const handleManualRefresh = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await fetchIntegratedData();
      setItems(result.items);
      setWarnings(result.warnings);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error al refrescar vista."
      );
    } finally {
      setLoading(false);
    }
  };

  const availableTechniques = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.artwork?.technique) {
        set.add(item.artwork.technique);
      }
    }
    return Array.from(set);
  }, [items]);

  return (
    <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 border-b border-[#F0ECE4] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#8C5828]">
            <Link2 className="h-3.5 w-3.5" />
            <span>Integración Cruzada · Supabase (SQL) + MongoDB Atlas (NoSQL)</span>
          </div>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#171614]">
            Detalle Integrado de Pedidos y Obras
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Cruza en tiempo real los pedidos relacionales de Supabase con las
            fichas, disponibilidad y notas documentales en MongoDB Atlas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleManualRefresh()}
          className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#DED8CD] bg-white px-4 py-2 text-xs font-medium text-[#171614] hover:border-[#8C5828]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Sincronizar vista</span>
        </button>
      </div>

      {/* Filtros cruzados */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full flex-1 sm:min-w-[240px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
          <input
            id="integrated-search"
            name="integratedSearch"
            aria-label="Buscar por cliente, título, técnica o etiqueta"
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Buscar por cliente (SQL), título, técnica o etiqueta (NoSQL)..."
            className="h-10 w-full rounded-full border border-[#DED8CD] bg-[#FAF8F5] pr-4 pl-9 text-xs text-[#171614] focus:border-[#8C5828] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          id="integrated-status-filter"
          name="integratedStatusFilter"
          aria-label="Filtrar por estado en Supabase"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | OrderStatus)
          }
          className="h-10 rounded-full border border-[#DED8CD] bg-[#FAF8F5] px-4 text-xs font-medium text-[#171614] focus:border-[#8C5828] focus:outline-none"
        >
          <option value="all">Estado (SQL): Todos</option>
          <option value="pending">Pendiente</option>
          <option value="paid">Pagado</option>
          <option value="shipped">Enviado</option>
          <option value="cancelled">Cancelado</option>
        </select>

        <select
          id="integrated-technique-filter"
          name="integratedTechniqueFilter"
          aria-label="Filtrar por técnica en MongoDB Atlas"
          value={techniqueFilter}
          onChange={(e) => setTechniqueFilter(e.target.value)}
          className="h-10 rounded-full border border-[#DED8CD] bg-[#FAF8F5] px-4 text-xs font-medium text-[#171614] focus:border-[#8C5828] focus:outline-none"
        >
          <option value="all">Técnica (NoSQL): Todas</option>
          {availableTechniques.map((tech) => (
            <option key={tech} value={tech}>
              {tech}
            </option>
          ))}
        </select>
      </div>

      {warnings.length > 0 && (
        <div className="mt-4 space-y-2">
          {warnings.map((warn, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          {errorMsg}
        </div>
      )}

      <div className="mt-6 space-y-5">
        {loading ? (
          <div className="h-44 animate-pulse rounded-xl bg-[#FAF8F5]" />
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F5] p-8 text-center text-sm text-[#6E6A63]">
            No hay pedidos que coincidan con el cruce de filtros actual.
          </div>
        ) : (
          items.map(({ order, artwork, notes }) => (
            <article
              key={order.id}
              className="grid gap-5 rounded-2xl border border-[#E5E0D8] bg-[#FCFBF9] p-5 lg:grid-cols-12"
            >
              {/* Columna Supabase (SQL) */}
              <div className="flex flex-col justify-between rounded-xl border border-[#E6DFD3] bg-white p-4 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5828]/30 bg-[#8C5828]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C5828]">
                      <HardDrive className="h-3 w-3" />
                      Supabase (SQL)
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        ORDER_STATUS_META[order.status].badgeClass
                      }`}
                    >
                      {ORDER_STATUS_META[order.status].label}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-xl font-semibold text-[#171614]">
                    {order.client?.full_name ?? "Cliente registrado"}
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    {order.client?.email ?? order.client_id}
                    {order.client?.phone ? ` · ${order.client.phone}` : ""}
                  </p>

                  <dl className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#F0ECE4] pt-3 text-xs">
                    <div>
                      <dt className="text-[#78716C]">Monto del pedido</dt>
                      <dd className="font-mono font-semibold text-[#171614]">
                        {formatMXN(Number(order.total_amount))}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#78716C]">Fecha</dt>
                      <dd className="font-mono text-[#171614]">
                        {new Date(order.created_at).toLocaleDateString("es-MX")}
                      </dd>
                    </div>
                  </dl>

                  {order.notes && (
                    <p className="mt-3 rounded-lg bg-[#FAF8F5] p-2.5 text-xs text-[#44403C]">
                      <strong className="text-[#171614]">Nota pedido:</strong>{" "}
                      {order.notes}
                    </p>
                  )}
                </div>

                <p className="mt-3 font-mono text-[10px] text-[#78716C]">
                  Order UUID: {order.id}
                </p>
              </div>

              {/* Columna MongoDB Atlas (NoSQL) */}
              <div className="flex flex-col justify-between rounded-xl border border-[#E6DFD3] bg-white p-4 lg:col-span-7">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#171614]/20 bg-[#171614] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                      <Database className="h-3 w-3" />
                      MongoDB Atlas (NoSQL)
                    </span>
                    {artwork && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          artwork.available
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {artwork.available ? "Disponible" : "No disponible"}
                      </span>
                    )}
                  </div>

                  {artwork ? (
                    <div className="mt-3 flex flex-col gap-4 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setLightboxArtwork(artwork)}
                        className="group h-28 w-36 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-[#E5E0D8] text-left focus:outline-none"
                        aria-label={`Ampliar imagen de ${artwork.title}`}
                      >
                        <ArtworkVisual
                          artwork={artwork}
                          className="h-full w-full p-1!"
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <h4 className="font-display text-2xl font-semibold text-[#171614]">
                          {artwork.title}
                        </h4>
                        <p className="text-xs font-medium text-[#44403C]">
                          {artwork.artist} · {artwork.technique} ·{" "}
                          {artwork.dimensions}
                        </p>

                        {artwork.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {artwork.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-[#F5F1EA] px-2 py-0.5 text-[10px] text-[#57534E]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-3 border-t border-[#F0ECE4] pt-2.5">
                          <p className="flex items-center gap-1 text-[11px] font-medium text-[#57534E]">
                            <MessageSquare className="h-3 w-3 text-[#8C5828]" />
                            <span>
                              Notas asociadas en artwork_notes ({notes.length})
                            </span>
                          </p>
                          {notes.length > 0 && (
                            <ul className="mt-1.5 space-y-1">
                              {notes.slice(0, 2).map((note) => (
                                <li
                                  key={note.id}
                                  className="truncate rounded bg-[#FAF8F5] px-2 py-1 text-[11px] text-[#44403C]"
                                >
                                  <strong className="text-[#171614]">
                                    {note.author}:
                                  </strong>{" "}
                                  {note.content}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-dashed border-[#DFD8CA] bg-[#FAF8F5] p-4 text-xs text-[#6E6A63]">
                      <p className="font-medium text-[#171614]">
                        {order.artwork_title_snapshot}
                      </p>
                      <p className="mt-1">
                        No se encontró el documento vinculado en MongoDB Atlas
                        (ID:{" "}
                        <code className="font-mono">
                          {order.artwork_mongo_id}
                        </code>
                        ).
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <ArtworkLightbox
        key={lightboxArtwork?.id ?? "integrated-lightbox-closed"}
        artwork={lightboxArtwork}
        onClose={() => setLightboxArtwork(null)}
      />
    </section>
  );
}
