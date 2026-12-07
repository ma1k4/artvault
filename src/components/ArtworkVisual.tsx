"use client";

import { useState } from "react";
import { ArtworkCanvas } from "@/components/ArtworkCanvas";
import type { Artwork } from "@/types/artwork";

interface ArtworkVisualProps {
  artwork: Pick<
    Artwork,
    "title" | "imageUrl" | "visualStyle" | "colorPalette"
  >;
  className?: string;
}

export function ArtworkVisual({ artwork, className = "" }: ArtworkVisualProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage =
    Boolean(artwork.imageUrl) && artwork.imageUrl !== failedUrl;

  if (showImage) {
    return (
      <div
        className={`relative overflow-hidden bg-[#EAE4DA] p-3 sm:p-4 shadow-inner ${className}`}
      >
        <div className="relative h-full w-full overflow-hidden border border-[#171614]/10 bg-white shadow-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artwork.imageUrl}
            alt={artwork.title}
            onError={() => setFailedUrl(artwork.imageUrl)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </div>
      </div>
    );
  }

  const palette: [string, string, string] = [
    artwork.colorPalette?.[0] ?? "#C87D4B",
    artwork.colorPalette?.[1] ?? "#1F3A52",
    artwork.colorPalette?.[2] ?? "#EFE6D8",
  ];

  return (
    <ArtworkCanvas
      style={artwork.visualStyle ?? "horizon"}
      palette={palette}
      title={artwork.title}
      className={className}
    />
  );
}
