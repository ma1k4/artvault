import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import {
  isValidUuid,
  VALID_ORDER_STATUSES,
  validateCreateOrder,
} from "@/lib/validation";
import {
  createOrderRecord,
  isSupabaseAdminConfigured,
  listOrders,
  SupabaseServiceError,
  toSafeSupabaseErrorMessage,
} from "@/services/supabaseService";
import {
  syncArtworkAvailability,
  validateArtworkAvailabilityForOrder,
} from "@/services/crossSyncService";
import type { OrderStatus } from "@/types/commerce";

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
  const authError = await requireAdminSession();
  if (authError) return authError;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase no está configurado. Completa las variables de entorno para crear pedidos.",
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

  const validation = validateCreateOrder(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const targetStatus = validation.data.status ?? "pending";
    const availabilityCheck = await validateArtworkAvailabilityForOrder(
      validation.data.artwork_mongo_id,
      targetStatus
    );

    if (!availabilityCheck.ok) {
      return NextResponse.json(
        { error: availabilityCheck.error },
        { status: availabilityCheck.statusCode }
      );
    }

    const order = await createOrderRecord(validation.data);
    const sync =
      targetStatus !== "cancelled"
        ? await syncArtworkAvailability(validation.data.artwork_mongo_id, false)
        : { syncStatus: "skipped" as const };

    return NextResponse.json(
      {
        order,
        syncStatus: sync.syncStatus,
        ...(sync.syncWarning ? { syncWarning: sync.syncWarning } : {}),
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
