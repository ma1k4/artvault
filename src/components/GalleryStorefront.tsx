"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { ArtworkCard } from "@/components/ArtworkCard";
import { ArtworkModal } from "@/components/ArtworkModal";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import { Navbar } from "@/components/Navbar";
import type { Artwork } from "@/types/artwork";

interface GalleryStorefrontProps {
  initialArtworks: Artwork[];
  initialSource?: "mongodb" | "curated-fallback";
}

export function GalleryStorefront({
  initialArtworks,
  initialSource = "curated-fallback",
}: GalleryStorefrontProps) {
  const [artworks, setArtworks] = useState<Artwork[]>(initialArtworks);
  const [catalogSource, setCatalogSource] = useState<
    "mongodb" | "curated-fallback"
  >(initialSource);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTechnique, setSelectedTechnique] = useState<string>("Todas");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState<Artwork | null>(null);
  const [bagIds, setBagIds] = useState<string[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [reservationSent, setReservationSent] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [buyerNotes, setBuyerNotes] = useState("");

  const syncCatalogFromApi = async () => {
    try {
      const res = await fetch("/api/artworks", { cache: "no-store" });
      const payload = res.ok ? await res.json() : null;
      if (payload?.artworks) {
        setArtworks(payload.artworks);
        if (
          payload.source === "mongodb" ||
          payload.source === "curated-fallback"
        ) {
          setCatalogSource(payload.source);
        }
      }
    } catch {
      // Mantiene el catálogo actual si falla la sincronización.
    }
  };

  useEffect(() => {
    let active = true;

    const refreshCatalog = () => {
      fetch("/api/artworks", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          if (!active || !payload?.artworks) return;
          setArtworks(payload.artworks);
          if (
            payload.source === "mongodb" ||
            payload.source === "curated-fallback"
          ) {
            setCatalogSource(payload.source);
          }
        })
        .catch(() => {
          // Mantiene el catálogo inicial SSR si falla la sincronización en segundo plano.
        });
    };

    refreshCatalog();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshCatalog();
      }
    };

    window.addEventListener("focus", refreshCatalog);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.removeEventListener("focus", refreshCatalog);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const techniqueFilters = useMemo(() => {
    const unique = Array.from(
      new Set(artworks.map((item) => item.technique).filter(Boolean))
    );
    return ["Todas", ...unique];
  }, [artworks]);

  const featuredArtwork = useMemo(
    () => artworks.find((item) => item.featured) ?? artworks[0],
    [artworks]
  );

  const filteredArtworks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return artworks.filter((item) => {
      if (selectedTechnique !== "Todas" && item.technique !== selectedTechnique) {
        return false;
      }
      if (onlyAvailable && !item.available) {
        return false;
      }
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.artist.toLowerCase().includes(query) ||
        (item.catalogCode ?? "").toLowerCase().includes(query) ||
        item.tags.some((t) => t.toLowerCase().includes(query))
      );
    });
  }, [artworks, onlyAvailable, searchQuery, selectedTechnique]);

  const bagItems = useMemo(
    () => artworks.filter((item) => bagIds.includes(item.id)),
    [artworks, bagIds]
  );

  const bagTotal = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.price, 0),
    [bagItems]
  );

  const toggleBagItem = (artwork: Artwork) => {
    setReservationSent(null);
    setCheckoutError(null);
    setBagIds((prev) =>
      prev.includes(artwork.id)
        ? prev.filter((id) => id !== artwork.id)
        : [...prev, artwork.id]
    );
  };

  const handleConfirmPurchase = async (event: React.FormEvent) => {
    event.preventDefault();
    if (bagItems.length === 0) return;

    setSubmittingCheckout(true);
    setCheckoutError(null);
    setReservationSent(null);

    try {
      // 1. Buscar cliente existente por correo o crear uno nuevo en Supabase
      let clientId = "";
      const normalizedEmail = buyerEmail.trim().toLowerCase();

      const createClientRes = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: buyerName,
          email: normalizedEmail,
          phone: buyerPhone,
          shipping_address: buyerAddress,
        }),
      });
      const createClientData = await createClientRes.json();

      if (createClientRes.ok && createClientData?.client?.id) {
        clientId = createClientData.client.id;
      } else if (createClientRes.status === 400) {
        const lookupRes = await fetch(
          `/api/clients?q=${encodeURIComponent(normalizedEmail)}`,
          { cache: "no-store" }
        );
        const lookupData = await lookupRes.json();
        const existing = (lookupData?.clients ?? []).find(
          (c: { email?: string; id?: string }) =>
            c.email?.toLowerCase() === normalizedEmail
        );
        if (existing?.id) {
          clientId = existing.id;
        } else {
          throw new Error(
            createClientData?.error || "No se pudo registrar el cliente."
          );
        }
      } else {
        throw new Error(
          createClientData?.error ||
            "No se pudo conectar con Supabase para registrar el cliente."
        );
      }

      // 2. Crear pedido(s) en Supabase y sincronizar available: false en MongoDB Atlas
      const warnings: string[] = [];
      for (const item of bagItems) {
        const orderRes = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: clientId,
            artwork_mongo_id: item.id,
            artwork_title_snapshot: item.title,
            total_amount: item.price,
            status: "pending",
            notes: buyerNotes.trim(),
          }),
        });
        const orderData = await orderRes.json();
        if (!orderRes.ok) {
          throw new Error(
            orderData?.error ||
              `No se pudo crear el pedido para "${item.title}".`
          );
        }
        if (orderData?.syncWarning) {
          warnings.push(orderData.syncWarning);
        }
      }

      setBagIds([]);
      setBuyerNotes("");
      await syncCatalogFromApi();

      setReservationSent(
        warnings.length > 0
          ? `Pedido registrado en Supabase con aviso: ${warnings.join(" ")}`
          : "Pedido registrado en Supabase y obra(s) marcadas como no disponibles en MongoDB Atlas."
      );
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "No se pudo completar el pedido."
      );
    } finally {
      setSubmittingCheckout(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar bagCount={bagItems.length} onOpenBag={() => setBagOpen(true)} />

      <main className="flex-1">
        {/* Hero Editorial */}
        <section className="border-b border-[#E5E0D8] bg-[#F5F1EA]">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-16">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D8CFC0] bg-white px-3 py-1 text-xs font-medium text-[#6E6A63]">
                <Database className="h-3.5 w-3.5 text-[#8C5828]" />
                <span>
                  Catálogo:{" "}
                  {catalogSource === "mongodb"
                    ? "Sincronizado en vivo con MongoDB Atlas"
                    : "Colección curatorial base (Demo)"}
                </span>
              </div>

              <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-[#171614] sm:text-5xl lg:text-6xl">
                Pintura contemporánea original, curada para coleccionistas.
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#57534E] sm:text-lg">
                ArtVault conecta talleres independientes con coleccionistas
                privados. Cada obra es una pieza única verificada con
                certificado de procedencia, notas curatoriales en MongoDB Atlas
                y almacenamiento de imágenes en Supabase Storage.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#catalogo"
                  className="inline-flex items-center gap-2 rounded-full bg-[#171614] px-6 py-3 text-sm font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828]"
                >
                  <span>Explorar colección</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-2 rounded-full border border-[#D2C9BA] bg-white px-5 py-3 text-sm font-medium text-[#171614] transition-colors hover:border-[#171614]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#8C5828]" />
                  <span>Gestionar obras y conexiones</span>
                </Link>
              </div>
            </div>

            {featuredArtwork && (
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-[#DFD8CA] bg-white p-4 shadow-xl">
                  <ArtworkVisual
                    artwork={featuredArtwork}
                    className="aspect-[4/3] w-full rounded-sm"
                  />
                  <div className="mt-4 flex items-end justify-between px-1 pb-1">
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#8C5828]">
                        Obra destacada ·{" "}
                        {featuredArtwork.catalogCode ||
                          `AV-${featuredArtwork.id.slice(-6).toUpperCase()}`}
                      </span>
                      <h2 className="font-display text-2xl font-semibold text-[#171614]">
                        {featuredArtwork.title}
                      </h2>
                      <p className="text-xs text-[#57534E]">
                        {featuredArtwork.artist} · {featuredArtwork.dimensions}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedArtwork(featuredArtwork)}
                      className="rounded-full border border-[#E5E0D8] px-3.5 py-1.5 text-xs font-medium text-[#171614] transition-colors hover:border-[#8C5828] hover:text-[#8C5828]"
                    >
                      Ver ficha
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Catálogo y Filtros */}
        <section
          id="catalogo"
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        >
          <div className="flex flex-col gap-4 border-b border-[#E5E0D8] pb-6 md:flex-row md:items-end md:justify-between">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#8C5828]">
                Exposición Actual
              </span>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#171614]">
                Catálogo de Obras Originales
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar obra, artista o etiqueta..."
                  className="h-10 w-64 rounded-full border border-[#DED8CD] bg-white pr-4 pl-9 text-sm text-[#171614] placeholder:text-[#A8A29E] focus:border-[#8C5828] focus:outline-none"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#DED8CD] bg-white px-3.5 py-2 text-xs font-medium text-[#44403C]">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="accent-[#8C5828]"
                />
                <span>Solo disponibles</span>
              </label>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {techniqueFilters.map((technique) => {
              const active = selectedTechnique === technique;
              return (
                <button
                  key={technique}
                  type="button"
                  onClick={() => setSelectedTechnique(technique)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#171614] text-[#FAF8F5]"
                      : "border border-[#E5E0D8] bg-white text-[#57534E] hover:border-[#8C5828] hover:text-[#171614]"
                  }`}
                >
                  {technique}
                </button>
              );
            })}
          </div>

          {filteredArtworks.length === 0 ? (
            <div className="mt-12 rounded-2xl border border-dashed border-[#D6CFC2] bg-white p-12 text-center">
              <p className="font-display text-2xl text-[#171614]">
                No hay obras que coincidan con tu filtro.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedTechnique("Todas");
                  setOnlyAvailable(false);
                }}
                className="mt-4 rounded-full bg-[#171614] px-4 py-2 text-xs font-medium text-white hover:bg-[#8C5828]"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredArtworks.map((artwork) => (
                <ArtworkCard
                  key={artwork.id}
                  artwork={artwork}
                  inBag={bagIds.includes(artwork.id)}
                  onSelect={setSelectedArtwork}
                  onToggleBag={toggleBagItem}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#E5E0D8] bg-[#F5F1EA] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-[#6E6A63] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            <strong className="font-semibold text-[#171614]">ArtVault</strong> ·
            Galería de pinturas originales · Next.js App Router, MongoDB Atlas &
            Supabase
          </p>
          <div className="flex items-center gap-4">
            <Link href="/admin" className="underline hover:text-[#171614]">
              Panel Administrativo
            </Link>
            <a
              href="/api/health"
              target="_blank"
              rel="noreferrer"
              className="font-mono underline hover:text-[#171614]"
            >
              /api/health
            </a>
          </div>
        </div>
      </footer>

      <ArtworkModal
        key={selectedArtwork?.id ?? "closed"}
        artwork={selectedArtwork}
        inBag={selectedArtwork ? bagIds.includes(selectedArtwork.id) : false}
        onClose={() => setSelectedArtwork(null)}
        onToggleBag={toggleBagItem}
      />

      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[#E5E0D8] bg-[#FAF8F5] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] px-6 py-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#171614]">
                  Tu Selección
                </h2>
                <p className="text-xs text-[#6E6A63]">
                  Obras originales reservadas para adquisición
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="rounded-full border border-[#E5E0D8] p-2 text-[#57534E] hover:text-[#171614]"
                aria-label="Cerrar selección"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {bagItems.length === 0 ? (
                <p className="text-sm text-[#6E6A63]">
                  Aún no has añadido obras originales a tu selección.
                </p>
              ) : (
                <ul className="space-y-4">
                  {bagItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E0D8] bg-white p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] text-[#8C5828]">
                          {item.catalogCode || `AV-${item.id.slice(-6).toUpperCase()}`}
                        </p>
                        <p className="truncate font-display text-lg font-semibold text-[#171614]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#6E6A63]">
                          {item.artist} · ${item.price.toLocaleString("en-US")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBagItem(item)}
                        className="rounded-full p-2 text-[#78716C] hover:bg-red-50 hover:text-red-700"
                        aria-label={`Quitar ${item.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {reservationSent && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <p>{reservationSent}</p>
                </div>
              )}

              {checkoutError && (
                <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                  {checkoutError}
                </div>
              )}

              {bagItems.length > 0 && (
                <form
                  id="gallery-checkout-form"
                  onSubmit={handleConfirmPurchase}
                  className="mt-6 space-y-3 rounded-xl border border-[#DFD8CA] bg-white p-4"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8C5828]">
                    Datos del coleccionista (Supabase)
                  </p>
                  <div>
                    <label
                      htmlFor="checkout-full-name"
                      className="block text-[11px] font-medium text-[#44403C]"
                    >
                      Nombre completo *
                    </label>
                    <input
                      id="checkout-full-name"
                      name="full_name"
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-email"
                      className="block text-[11px] font-medium text-[#44403C]"
                    >
                      Correo electrónico *
                    </label>
                    <input
                      id="checkout-email"
                      name="email"
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-[11px] font-medium text-[#44403C]"
                      >
                        Teléfono
                      </label>
                      <input
                        id="checkout-phone"
                        name="phone"
                        type="text"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkout-address"
                        className="block text-[11px] font-medium text-[#44403C]"
                      >
                        Ciudad / Envío
                      </label>
                      <input
                        id="checkout-address"
                        name="shipping_address"
                        type="text"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-notes"
                      className="block text-[11px] font-medium text-[#44403C]"
                    >
                      Notas de entrega
                    </label>
                    <input
                      id="checkout-notes"
                      name="notes"
                      type="text"
                      value={buyerNotes}
                      onChange={(e) => setBuyerNotes(e.target.value)}
                      placeholder="Opcional"
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    />
                  </div>
                </form>
              )}
            </div>

            <div className="border-t border-[#E5E0D8] bg-white p-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#6E6A63]">Subtotal estimado</span>
                <span className="font-mono text-lg font-semibold text-[#171614]">
                  ${bagTotal.toLocaleString("en-US")} USD
                </span>
              </div>
              <button
                type="submit"
                form="gallery-checkout-form"
                disabled={bagItems.length === 0 || submittingCheckout}
                className="mt-4 w-full rounded-full bg-[#171614] py-3 text-sm font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828] disabled:cursor-not-allowed disabled:bg-[#D6CFC2]"
              >
                {submittingCheckout
                  ? "Procesando pedido..."
                  : "Confirmar pedido"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
