"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import type { Artwork } from "@/types/artwork";

interface FeaturedCarouselProps {
  artworks: Artwork[];
  onOpenLightbox: (artwork: Artwork) => void;
  onSelectArtwork: (artwork: Artwork) => void;
}

export function FeaturedCarousel({
  artworks,
  onOpenLightbox,
  onSelectArtwork,
}: FeaturedCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = artworks.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const currentArtwork = artworks[safeIndex];

  useEffect(() => {
    if (count <= 1 || paused) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 5000);

    return () => clearInterval(timer);
  }, [count, paused]);

  if (!currentArtwork) return null;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % count);
  };

  return (
    <div
      className="rounded-2xl border border-[#DFD8CA] bg-white p-4 shadow-xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-sm">
        {artworks.map((artwork, index) => {
          const isActive = index === safeIndex;
          return (
            <button
              key={artwork.id}
              type="button"
              onClick={() => onOpenLightbox(artwork)}
              aria-hidden={!isActive}
              tabIndex={isActive ? 0 : -1}
              aria-label={`Ampliar imagen de ${artwork.title}`}
              className={`group absolute inset-0 block h-full w-full cursor-zoom-in text-left transition-all duration-700 ease-out focus:outline-none motion-reduce:transition-none ${
                isActive
                  ? "z-10 opacity-100 scale-100"
                  : "pointer-events-none z-0 opacity-0 scale-[1.02]"
              }`}
            >
              <ArtworkVisual
                artwork={artwork}
                className="h-full w-full rounded-sm"
              />
            </button>
          );
        })}

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Obra anterior"
              className="absolute top-1/2 left-2.5 z-20 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/45 text-white backdrop-blur-xs transition-colors hover:bg-black/75"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Siguiente obra"
              className="absolute top-1/2 right-2.5 z-20 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/45 text-white backdrop-blur-xs transition-colors hover:bg-black/75"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 px-1 pb-1">
        <div className="min-w-0">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#8C5828]">
            Obra destacada ·{" "}
            {currentArtwork.catalogCode ||
              `AV-${currentArtwork.id.slice(-6).toUpperCase()}`}
          </span>
          <h2 className="truncate font-display text-2xl font-semibold text-[#171614]">
            {currentArtwork.title}
          </h2>
          <p className="text-xs text-[#57534E]">
            {currentArtwork.artist} · {currentArtwork.dimensions}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectArtwork(currentArtwork)}
          className="shrink-0 rounded-full border border-[#E5E0D8] px-3.5 py-1.5 text-xs font-medium text-[#171614] transition-colors hover:border-[#8C5828] hover:text-[#8C5828]"
        >
          Ver ficha
        </button>
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5 pb-1">
          {artworks.map((artwork, index) => (
            <button
              key={artwork.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Ver ${artwork.title}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                index === safeIndex
                  ? "w-5 bg-[#8C5828]"
                  : "w-1.5 bg-[#D8D1C7] hover:bg-[#A8A29E]"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
