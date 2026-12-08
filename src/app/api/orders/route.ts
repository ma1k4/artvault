import { NextRequest, NextResponse, connection } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";
import { checkOrderRateLimit } from "@/lib/rateLimit";
import {
  isValidMongoId,
  isValidUuid,
  VALID_ORDER_STATUSES,
  validateCreateClient,
} from "@/lib/validation";
import { syncArtworkAvailability } from "@/services/crossSyncService";
import {
  getArtworkByIdFromMongo,
  isMongoConfigured,
} from "@/services/mongoService";
import {
  countActiveOrdersForClient,
  createOrderRecord,
  findOrCreateClientByEmail,
  getClientById,
  isSupabaseAdminConfigured,
  listOrders,
  SupabaseServiceError,
  toSafeSupabaseErrorMessage,
} from "@/services/supabaseService";
import type { Artwork } from "@/types/artwork";
import type { Order, OrderStatus } from "@/types/commerce";

const MAX_ARTWORKS_PER_ORDER = 3;
const MAX_ACTIVE_ORDERS_PER_CLIENT = 3;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function GET(request: NextRequest) {
  await connection();

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase no está configurado. Completa NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 500 }
    );
  }

  const { searchParams } = request.nextUrl;
  const rawStatus = searchParams.get("status")?.trim() || undefined;
  const clientId = searchParams.get("clientId")?.trim() || undefined;

  if (
    rawStatus &&
    !VALID_ORDER_STATUSES.includes(rawStatus as OrderStatus)
  ) {
    return NextResponse.json(
      {
        error:
          "El parámetro 'status' debe ser 'pending', 'paid', 'shipped' o 'cancelled'.",
      },
      { status: 400 }
    );
  }

  if (clientId && !isValidUuid(clientId)) {
    return NextResponse.json(
      { error: "El parámetro 'clientId' no es un UUID válido." },
      { status: 400 }
    );
  }

  try {
    const orders = await listOrders({
      status: rawStatus as OrderStatus | undefined,
      clientId,
    });

    return NextResponse.json(
      { count: orders.length, orders },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SupabaseServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        error: toSafeSupabaseErrorMessage(
          error,
          "Error interno al consultar los pedidos en Supabase."
        ),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase no está configurado. Completa las variables de entorno para crear pedidos.",
      },
      { status: 500 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      {
        error:
          "MongoDB Atlas no está configurado para verificar disponibilidad y precios reales.",
      },
      { status: 500 }
    );
  }

  // Rate limit por IP (máximo 5 solicitudes de pedido cada 15 minutos)
  const ip = getClientIp(request);
  const rateCheck = checkOrderRateLimit(ip);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error:
          "Has alcanzado el límite de pedidos recientes. Intenta nuevamente en unos minutos.",
      },
      {
        status: 429,
        headers: rateCheck.retryAfterSeconds
          ? { "Retry-After": String(rateCheck.retryAfterSeconds) }
          : undefined,
      }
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

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "El cuerpo JSON del pedido es inválido." },
      { status: 400 }
    );
  }

  const raw = body as Record<string, unknown>;
  const notes = typeof raw.notes === "string" ? raw.notes.trim() : "";
  if (notes.length > 500) {
    return NextResponse.json(
      { error: "Las notas del pedido no pueden exceder 500 caracteres." },
      { status: 400 }
    );
  }

  // Extraer lista de obras (1..3) ya sea mediante `items` o `artwork_mongo_id`
  const rawArtworkIds: string[] = [];
  if (Array.isArray(raw.items)) {
    for (const item of raw.items) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).artwork_mongo_id === "string"
      ) {
        rawArtworkIds.push(
          ((item as Record<string, unknown>).artwork_mongo_id as string).trim()
        );
      }
    }
  } else if (typeof raw.artwork_mongo_id === "string") {
    rawArtworkIds.push(raw.artwork_mongo_id.trim());
  }

  const artworkIds = Array.from(new Set(rawArtworkIds.filter(Boolean)));
  if (artworkIds.length === 0) {
    return NextResponse.json(
      { error: "Debes seleccionar al menos una obra válida." },
      { status: 400 }
    );
  }
  if (artworkIds.length > MAX_ARTWORKS_PER_ORDER) {
    return NextResponse.json(
      {
        error: `Por seguridad, solo puedes incluir hasta ${MAX_ARTWORKS_PER_ORDER} obras por pedido.`,
      },
      { status: 400 }
    );
  }

  for (const id of artworkIds) {
    if (!isValidMongoId(id)) {
      return NextResponse.json(
        { error: "Uno de los identificadores de obra no es un ObjectId válido." },
        { status: 400 }
      );
    }
  }

  // Solo un administrador autenticado puede forzar un estado distinto de "pending"
  const adminSession = await getAdminSession();
  let targetStatus: OrderStatus = "pending";
  if (adminSession.authenticated && typeof raw.status === "string") {
    if (!VALID_ORDER_STATUSES.includes(raw.status as OrderStatus)) {
      return NextResponse.json(
        {
          error:
            "El campo 'status' debe ser 'pending', 'paid', 'shipped' o 'cancelled'.",
        },
        { status: 400 }
      );
    }
    targetStatus = raw.status as OrderStatus;
  }

  try {
    // 1. Verificar existencia, disponibilidad y precio real en MongoDB Atlas
    const verifiedArtworks: Artwork[] = [];
    for (const artId of artworkIds) {
      const artwork = await getArtworkByIdFromMongo(artId);
      if (!artwork) {
        return NextResponse.json(
          { error: "Una de las obras seleccionadas no existe en MongoDB Atlas." },
          { status: 404 }
        );
      }
      if (targetStatus !== "cancelled" && !artwork.available) {
        return NextResponse.json(
          {
            error: `La obra "${artwork.title}" ya no está disponible para la venta.`,
          },
          { status: 400 }
        );
      }
      verifiedArtworks.push(artwork);
    }

    // 2. Resolver cliente (por client_id existente o por datos de comprador)
    let clientId = "";
    if (typeof raw.client_id === "string" && raw.client_id.trim()) {
      const candidateId = raw.client_id.trim();
      if (!isValidUuid(candidateId)) {
        return NextResponse.json(
          { error: "El campo 'client_id' debe ser un UUID válido." },
          { status: 400 }
        );
      }
      const existing = await getClientById(candidateId);
      if (!existing) {
        return NextResponse.json(
          { error: "El cliente seleccionado no existe en Supabase." },
          { status: 404 }
        );
      }
      clientId = existing.id;
    } else if (raw.client && typeof raw.client === "object") {
      const clientValidation = validateCreateClient(raw.client);
      if (!clientValidation.ok) {
        return NextResponse.json(
          { error: clientValidation.error },
          { status: 400 }
        );
      }
      const c = clientValidation.data;
      if (c.full_name.length < 2 || c.full_name.length > 100) {
        return NextResponse.json(
          { error: "El nombre completo debe tener entre 2 y 100 caracteres." },
          { status: 400 }
        );
      }
      if (c.email.length > 150) {
        return NextResponse.json(
          { error: "El correo electrónico no puede exceder 150 caracteres." },
          { status: 400 }
        );
      }
      if (c.phone.length > 30) {
        return NextResponse.json(
          { error: "El teléfono no puede exceder 30 caracteres." },
          { status: 400 }
        );
      }
      if (c.shipping_address.length > 300) {
        return NextResponse.json(
          { error: "La dirección de envío no puede exceder 300 caracteres." },
          { status: 400 }
        );
      }
      const resolvedClient = await findOrCreateClientByEmail(c);
      clientId = resolvedClient.id;
    } else {
      return NextResponse.json(
        { error: "Debes proporcionar los datos del cliente o un 'client_id'." },
        { status: 400 }
      );
    }

    // 3. Límite de pedidos activos (pending/paid) por cliente
    const activeOrdersCount = await countActiveOrdersForClient(clientId);
    if (activeOrdersCount + verifiedArtworks.length > MAX_ACTIVE_ORDERS_PER_CLIENT) {
      return NextResponse.json(
        {
          error: `Has alcanzado el límite de ${MAX_ACTIVE_ORDERS_PER_CLIENT} pedidos activos simultáneos para este cliente.`,
        },
        { status: 429 }
      );
    }

    // 4. Crear pedidos en Supabase usando el precio real de MongoDB (MXN) y sincronizar disponibilidad
    const createdOrders: Order[] = [];
    const syncWarnings: string[] = [];
    let finalSyncStatus: "synced" | "partial" | "skipped" = "synced";

    for (const artwork of verifiedArtworks) {
      const order = await createOrderRecord({
        client_id: clientId,
        artwork_mongo_id: artwork.id,
        artwork_title_snapshot: artwork.title,
        total_amount: artwork.price,
        status: targetStatus,
        notes,
      });
      createdOrders.push(order);

      if (targetStatus !== "cancelled") {
        const sync = await syncArtworkAvailability(artwork.id, false);
        if (sync.syncStatus === "partial") {
          finalSyncStatus = "partial";
        } else if (
          sync.syncStatus === "skipped" &&
          finalSyncStatus === "synced"
        ) {
          finalSyncStatus = "skipped";
        }
        if (sync.syncWarning) {
          syncWarnings.push(sync.syncWarning);
        }
      }
    }

    return NextResponse.json(
      {
        order: createdOrders[0],
        orders: createdOrders,
        syncStatus: finalSyncStatus,
        ...(syncWarnings.length > 0
          ? { syncWarning: syncWarnings.join(" ") }
          : {}),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SupabaseServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        error: toSafeSupabaseErrorMessage(
          error,
          "Error interno al registrar el pedido en Supabase."
        ),
      },
      { status: 500 }
    );
  }
}
