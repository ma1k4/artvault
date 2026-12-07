import { Suspense } from "react";
import { connection } from "next/server";
import { GalleryStorefront } from "@/components/GalleryStorefront";
import { CURATED_ARTWORKS } from "@/lib/catalog";
import { listArtworksFromMongo } from "@/services/mongoService";

async function LiveGallery() {
  await connection();

  let initialArtworks = CURATED_ARTWORKS;
  let initialSource: "mongodb" | "curated-fallback" = "curated-fallback";

  try {
    const mongoArtworks = await listArtworksFromMongo();
    if (mongoArtworks !== null) {
      initialArtworks = mongoArtworks;
      initialSource = "mongodb";
    }
  } catch {
    // Fallback al catálogo curatorial si MongoDB Atlas no responde temporalmente.
  }

  return (
    <GalleryStorefront
      initialArtworks={initialArtworks}
      initialSource={initialSource}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <GalleryStorefront
          initialArtworks={CURATED_ARTWORKS}
          initialSource="curated-fallback"
        />
      }
    >
      <LiveGallery />
    </Suspense>
  );
}
