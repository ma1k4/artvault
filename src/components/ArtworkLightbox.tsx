"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ArtworkCanvas } from "@/components/ArtworkCanvas";
import type { Artwork } from "@/types/artwork";

interface ArtworkLightboxProps {
  artwork: Artwork | null;
  onClose: () => void;
}

export function ArtworkLightbox({ artwork, onClose }: ArtworkLightboxProps) {
  const [visible, setVisible] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!artwork) return;

    const frame = requestAnimationFrame(() => {
      setVisible(true);
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setVisible(false);
        setTimeout(onClose, 180);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [artwork, onClose]);

  if (!artwork) return null;

  const handleRequestClose = () => {
    setVisible(false);
    setTimeout(onClose, 180);
  };

  const showImage =
    Boolean(artwork.imageUrl) && artwork.imageUrl !== failedUrl;

  const palette: [string, string, string] = [
    artwork.colorPalette?.[0] ?? "#C87D4B",
    artwork.colorPalette?.[1] ?? "#1F3A52",
    artwork.colorPalette?.[2] ?? "#EFE6D8",
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visor completo de ${artwork.title}`}
      onClick={handleRequestClose}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-sm transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleRequestClose();
        }}
        className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white transition-colors hover:bg-white hover:text-[#171614]"
        aria-label="Cerrar visor"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[86vh] max-w-[92vw] flex-col items-center transition-all duration-200 ease-out motion-reduce:transition-none ${
          visible ? "scale-100 translate-y-0" : "scale-95 translate-y-2"
        }`}
      >
        {showImage ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={artwork.imageUrl}
            alt={artwork.title}
            onError={() => setFailedUrl(artwork.imageUrl)}
            className="max-h-[78vh] max-w-[90vw] w-auto h-auto rounded-sm object-contain shadow-2xl"
          />
        ) : (
          <ArtworkCanvas
            style={artwork.visualStyle ?? "horizon"}
            palette={palette}
            title={artwork.title}
            className="w-[min(86vw,760px)] aspect-[4/3] rounded-sm shadow-2xl"
          />
        )}

        <div className="mt-4 text-center text-white/90">
          <p className="font-display text-xl font-semibold tracking-tight text-white">
            {artwork.title}
          </p>
          <p className="mt-0.5 text-xs text-white/70">
            {artwork.artist} · {artwork.technique} · {artwork.dimensions}
          </p>
        </div>
      </div>
    </div>
  );
}
