"use client";

import { Eye, Plus, Check } from "lucide-react";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import { formatMXN } from "@/lib/currency";
import type { Artwork } from "@/types/artwork";

interface ArtworkCardProps {
  artwork: Artwork;
  inBag: boolean;
  onSelect: (artwork: Artwork) => void;
  onToggleBag: (artwork: Artwork) => void;
  onOpenLightbox?: (artwork: Artwork) => void;
}

export function ArtworkCard({
  artwork,
  inBag,
  onSelect,
  onToggleBag,
  onOpenLightbox,
}: ArtworkCardProps) {
  const canReserve = artwork.available;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E0D8] bg-white transition-all duration-300 hover:-translate-y-0.5 hover:border-[#CBBFA8] hover:shadow-lg">
      <button
        type="button"
        onClick={() =>
          onOpenLightbox ? onOpenLightbox(artwork) : onSelect(artwork)
        }
        className="relative block cursor-zoom-in text-left focus:outline-none"
        aria-label={`Ampliar imagen de ${artwork.title}`}
      >
        <ArtworkVisual artwork={artwork} className="aspect-[4/3] w-full" />
        <span
          className={`absolute top-3 right-3 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            canReserve
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-amber-50 text-amber-800 border-amber-200"
          }`}
        >
          {canReserve ? "Disponible" : "Apartada / Vendida"}
        </span>
      </button>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8C5828]">
              {artwork.catalogCode || `AV-${artwork.id.slice(-6).toUpperCase()}`}
            </span>
            {artwork.year && (
              <span className="text-xs text-[#6E6A63]">{artwork.year}</span>
            )}
          </div>

          <h3 className="mt-1.5 font-display text-2xl font-semibold leading-snug text-[#171614] transition-colors group-hover:text-[#8C5828]">
            {artwork.title}
          </h3>
          <p className="mt-0.5 text-sm font-medium text-[#44403C]">
            {artwork.artist}
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            {artwork.technique} · {artwork.dimensions}
          </p>

          {artwork.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {artwork.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[#F5F1EA] px-2 py-0.5 text-[10px] font-medium text-[#57534E]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[#F0ECE4] pt-4">
          <div>
            <span className="block text-[10px] uppercase tracking-widest text-[#78716C]">
              Valor obra original
            </span>
            <span className="font-mono text-base font-semibold text-[#171614]">
              {formatMXN(artwork.price)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelect(artwork)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E0D8] text-[#57534E] transition-colors hover:border-[#171614] hover:text-[#171614]"
              title="Ver ficha técnica y notas"
              aria-label={`Ver ficha técnica de ${artwork.title}`}
            >
              <Eye className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={!canReserve}
              onClick={() => onToggleBag(artwork)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                !canReserve
                  ? "cursor-not-allowed bg-[#F2EEE7] text-[#A8A29E]"
                  : inBag
                  ? "bg-[#8C5828] text-white hover:bg-[#73461E]"
                  : "bg-[#171614] text-[#FAF8F5] hover:bg-[#8C5828]"
              }`}
            >
              {inBag ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>En selección</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{canReserve ? "Reservar" : "Apartada"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
