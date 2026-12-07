import { isValidMongoId } from "@/lib/validation";
import {
  getArtworkByIdFromMongo,
  isMongoConfigured,
  listArtworkNotesFromMongo,
  listArtworksFromMongo,
  updateArtworkInMongo,
} from "@/services/mongoService";
import {
  hasOtherActiveOrdersForArtwork,
  isSupabaseAdminConfigured,
  listOrders,
  toSafeSupabaseErrorMessage,
} from "@/services/supabaseService";
import type { Artwork, ArtworkNote } from "@/types/artwork";
import type { IntegratedOrderItem, OrderStatus } from "@/types/commerce";

export interface CrossSyncResult {
  syncStatus: "synced" | "partial" | "skipped";
  artworkAvailable?: boolean;
  syncWarning?: string;
}

/**
 * Valida antes de crear un pedido que, si la obra reside en MongoDB Atlas,
 * exista y esté disponible (salvo que el pedido se cree ya cancelado).
 */
export async function validateArtworkAvailabilityForOrder(
  artworkMongoId: string,
  targetStatus: OrderStatus
): Promise<{ ok: true } | { ok: false; statusCode: 400 | 404 | 500; error: string }> {
  if (!isValidMongoId(artworkMongoId) || !isMongoConfigured()) {
    return { ok: true };
  }

  try {
    const artwork = await getArtworkByIdFromMongo(artworkMongoId);
    if (!artwork) {
      return {
        ok: false,
        statusCode: 404,
        error: "La obra seleccionada no existe en MongoDB Atlas.",
      };
    }

    if (targetStatus !== "cancelled" && !artwork.available) {
      return {
        ok: false,
        statusCode: 400,
        error: `La obra "${artwork.title}" ya no está disponible para la venta en MongoDB Atlas.`,
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      statusCode: 500,
      error: "No se pudo verificar la disponibilidad de la obra en MongoDB Atlas.",
    };
  }
}

/**
 * Sincroniza el campo `available` de una obra en MongoDB Atlas tras crear,
 * actualizar o eliminar un pedido en Supabase.
 */
export async function syncArtworkAvailability(
  artworkMongoId: string,
  available: boolean
): Promise<CrossSyncResult> {
  const normalizedId = artworkMongoId.trim();

  if (!isValidMongoId(normalizedId)) {
    return {
      syncStatus: "skipped",
      syncWarning:
        "El identificador de obra no corresponde a un ObjectId de MongoDB; no se actualizó disponibilidad en Atlas.",
    };
  }

  if (!isMongoConfigured()) {
    return {
      syncStatus: "skipped",
      syncWarning:
        "MongoDB Atlas no está configurado; la disponibilidad de la obra no se actualizó.",
    };
  }

  try {
    const updated = await updateArtworkInMongo(normalizedId, { available });
    if (!updated) {
      return {
        syncStatus: "partial",
        syncWarning:
          "Operación guardada en Supabase, pero no se encontró la obra en MongoDB Atlas para actualizar su disponibilidad.",
      };
    }

    return {
      syncStatus: "synced",
      artworkAvailable: updated.available,
    };
  } catch (error) {
    const reason =
      error instanceof Error
        ? error.message.slice(0, 140)
        : "Error de conexión";
    return {
      syncStatus: "partial",
      syncWarning: `Operación guardada en Supabase, pero falló la actualización de disponibilidad en MongoDB Atlas (${reason}).`,
    };
  }
}

/**
 * Restaura `available: true` en MongoDB Atlas solo si la obra no tiene otros
 * pedidos activos (no cancelados) en Supabase.
 */
export async function restoreArtworkAvailabilityIfNoActiveOrders(
  artworkMongoId: string,
  excludeOrderId?: string
): Promise<CrossSyncResult> {
  const normalizedId = artworkMongoId.trim();

  try {
    const hasOtherActive = await hasOtherActiveOrdersForArtwork(
      normalizedId,
      excludeOrderId
    );
    if (hasOtherActive) {
      return {
        syncStatus: "skipped",
        artworkAvailable: false,
        syncWarning:
          "La obra permanece como no disponible porque tiene otro pedido activo en Supabase.",
      };
    }
  } catch {
    return {
      syncStatus: "partial",
      syncWarning:
        "Pedido actualizado/eliminado en Supabase, pero no se pudo verificar otros pedidos activos para restaurar disponibilidad en MongoDB Atlas.",
    };
  }

  return syncArtworkAvailability(normalizedId, true);
}

/**
 * Consulta y cruza pedidos de Supabase (SQL) con obras y notas de MongoDB Atlas (NoSQL),
 * soportando filtros combinados entre ambas bases de datos.
 */
export async function getIntegratedOrders(filter?: {
  status?: OrderStatus;
  clientId?: string;
  technique?: string;
  q?: string;
}): Promise<{
  items: IntegratedOrderItem[];
  warnings: string[];
}> {
  const warnings: string[] = [];

  if (!isSupabaseAdminConfigured()) {
    throw new Error(
      "Supabase no está configurado. Completa NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const [ordersResult, artworksResult, notesResult] = await Promise.allSettled([
    listOrders({ status: filter?.status, clientId: filter?.clientId }),
    isMongoConfigured() ? listArtworksFromMongo() : Promise.resolve(null),
    isMongoConfigured() ? listArtworkNotesFromMongo() : Promise.resolve(null),
  ]);

  if (ordersResult.status === "rejected") {
    throw new Error(
      toSafeSupabaseErrorMessage(
        ordersResult.reason,
        "No se pudieron consultar los pedidos en Supabase."
      )
    );
  }

  const orders = ordersResult.value;
  let artworks: Artwork[] = [];
  let notes: ArtworkNote[] = [];

  if (!isMongoConfigured()) {
    warnings.push(
      "MongoDB Atlas no está configurado; solo se muestran los datos relacionales de Supabase."
    );
  } else {
    if (artworksResult.status === "fulfilled" && artworksResult.value) {
      artworks = artworksResult.value;
    } else if (artworksResult.status === "rejected") {
      warnings.push(
        "No se pudieron obtener los detalles de obras desde MongoDB Atlas."
      );
    }

    if (notesResult.status === "fulfilled" && notesResult.value) {
      notes = notesResult.value;
    } else if (notesResult.status === "rejected") {
      warnings.push(
        "No se pudieron obtener las notas desde MongoDB Atlas."
      );
    }
  }

  const artworkMap = new Map<string, Artwork>();
  for (const art of artworks) {
    artworkMap.set(art.id, art);
  }

  const notesByArtwork = new Map<string, ArtworkNote[]>();
  for (const note of notes) {
    const bucket = notesByArtwork.get(note.artworkId) ?? [];
    bucket.push(note);
    notesByArtwork.set(note.artworkId, bucket);
  }

  let items: IntegratedOrderItem[] = orders.map((order) => ({
    order,
    artwork: artworkMap.get(order.artwork_mongo_id) ?? null,
    notes: notesByArtwork.get(order.artwork_mongo_id) ?? [],
  }));

  if (filter?.technique) {
    const targetTech = filter.technique.trim().toLowerCase();
    items = items.filter(
      (item) => item.artwork?.technique.toLowerCase() === targetTech
    );
  }

  if (filter?.q && filter.q.trim()) {
    const q = filter.q.trim().toLowerCase();
    items = items.filter((item) => {
      const inOrder =
        item.order.artwork_title_snapshot.toLowerCase().includes(q) ||
        item.order.notes.toLowerCase().includes(q) ||
        (item.order.client?.full_name ?? "").toLowerCase().includes(q) ||
        (item.order.client?.email ?? "").toLowerCase().includes(q);

      const inArtwork =
        (item.artwork?.title ?? "").toLowerCase().includes(q) ||
        (item.artwork?.artist ?? "").toLowerCase().includes(q) ||
        (item.artwork?.technique ?? "").toLowerCase().includes(q) ||
        (item.artwork?.tags ?? []).some((t) => t.toLowerCase().includes(q));

      return inOrder || inArtwork;
    });
  }

  return { items, warnings };
}
