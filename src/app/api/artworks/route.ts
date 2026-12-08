import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { CURATED_ARTWORKS } from "@/lib/catalog";
import { validateCreateArtwork } from "@/lib/validation";
import {
  createArtworkInMongo,
  isMongoConfigured,
  listArtworksFromMongo,
} from "@/services/mongoService";

export async function GET(request: NextRequest) {
  await connection();

  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim() || undefined;
  const technique = searchParams.get("technique")?.trim() || undefined;
  const tag = searchParams.get("tag")?.trim() || undefined;
  const availableParam = searchParams.get("available");
  const minPriceParam = searchParams.get("minPrice");
  const maxPriceParam = searchParams.get("maxPrice");

  let available: boolean | undefined;
  if (availableParam === "true") available = true;
  if (availableParam === "false") available = false;

  const minPrice =
    minPriceParam && Number.isFinite(Number(minPriceParam))
      ? Number(minPriceParam)
      : undefined;
  const maxPrice =
    maxPriceParam && Number.isFinite(Number(maxPriceParam))
      ? Number(maxPriceParam)
      : undefined;

  try {
    const mongoArtworks = await listArtworksFromMongo({
      q,
      technique,
      available,
      tag,
      minPrice,
      maxPrice,
    });

    if (mongoArtworks !== null) {
      return NextResponse.json(
        {
          source: "mongodb",
          count: mongoArtworks.length,
          artworks: mongoArtworks,
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            Pragma: "no-cache",
            Expires: "0",
          },
        }
      );
    }

    const filteredDemo = CURATED_ARTWORKS.filter((item) => {
      if (technique && item.technique !== technique) return false;
      if (typeof available === "boolean" && item.available !== available) {
        return false;
      }
      if (tag && !item.tags.includes(tag)) return false;
      if (typeof minPrice === "number" && item.price < minPrice) return false;
      if (typeof maxPrice === "number" && item.price > maxPrice) return false;
      if (q) {
        const lower = q.toLowerCase();
        const matches =
          item.title.toLowerCase().includes(lower) ||
          item.artist.toLowerCase().includes(lower) ||
          item.description.toLowerCase().includes(lower) ||
          item.technique.toLowerCase().includes(lower) ||
          item.tags.some((t) => t.toLowerCase().includes(lower));
        if (!matches) return false;
      }
      return true;
    });

    return NextResponse.json(
      {
        source: "curated-fallback",
        count: filteredDemo.length,
        artworks: filteredDemo,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      {
        error: "No se pudo consultar la colección de obras en MongoDB Atlas.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  if (!isMongoConfigured()) {
    return NextResponse.json(
      {
        error:
          "MongoDB Atlas no está configurado. Define MONGODB_URI y MONGODB_DB para crear obras.",
      },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la solicitud debe ser JSON válido." },
      { status: 400 }
    );
  }

  const validation = validateCreateArtwork(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const artwork = await createArtworkInMongo(validation.data);
    return NextResponse.json({ artwork }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Error interno al guardar la obra en MongoDB Atlas." },
      { status: 500 }
    );
  }
}
