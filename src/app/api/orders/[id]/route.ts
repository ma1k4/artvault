import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { isValidUuid, validateUpdateOrder } from "@/lib/validation";
import {
  deleteOrderRecord,
  getOrderById,
  isSupabaseAdminConfigured,
  SupabaseServiceError,
  toSafeSupabaseErrorMessage,
  updateOrderRecord,
} from "@/services/supabaseService";
import {
  restoreArtworkAvailabilityIfNoActiveOrders,
  syncArtworkAvailability,
} from "@/services/crossSyncService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "El identificador de pedido no es un UUID válido." },
      { status: 400 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Supabase no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    const order = await getOrderById(id);
    if (!order) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { order },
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
          "Error interno al procesar el pedido en Supabase."
        ),
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "El identificador de pedido no es un UUID válido." },
      { status: 400 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Supabase no está configurado en el servidor." },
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

  const validation = validateUpdateOrder(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const existingOrder = await getOrderById(id);
    if (!existingOrder) {
      return NextResponse.json(
        { error: "Pedido no encontrado para actualizar." },
        { status: 404 }
      );
    }

    const order = await updateOrderRecord(id, validation.data);
    if (!order) {
      return NextResponse.json(
        { error: "Pedido no encontrado para actualizar." },
        { status: 404 }
      );
    }

    let syncStatus: "synced" | "partial" | "skipped" = "skipped";
    let syncWarning: string | undefined;

    if (
      validation.data.status &&
      validation.data.status !== existingOrder.status
    ) {
      const sync =
        validation.data.status === "cancelled"
          ? await restoreArtworkAvailabilityIfNoActiveOrders(
              order.artwork_mongo_id,
              order.id
            )
          : await syncArtworkAvailability(order.artwork_mongo_id, false);
      syncStatus = sync.syncStatus;
      syncWarning = sync.syncWarning;
    }

    return NextResponse.json(
      {
        order,
        syncStatus,
        ...(syncWarning ? { syncWarning } : {}),
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof SupabaseServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Error interno al actualizar el pedido en Supabase." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "El identificador de pedido no es un UUID válido." },
      { status: 400 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Supabase no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    const existingOrder = await getOrderById(id);
    if (!existingOrder) {
      return NextResponse.json(
        { error: "Pedido no encontrado para eliminar." },
        { status: 404 }
      );
    }

    const deleted = await deleteOrderRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Pedido no encontrado para eliminar." },
        { status: 404 }
      );
    }

    const sync =
      existingOrder.status !== "cancelled"
        ? await restoreArtworkAvailabilityIfNoActiveOrders(
            existingOrder.artwork_mongo_id,
            existingOrder.id
          )
        : { syncStatus: "skipped" as const };

    return NextResponse.json(
      {
        deleted: true,
        id,
        syncStatus: sync.syncStatus,
        ...(sync.syncWarning ? { syncWarning: sync.syncWarning } : {}),
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof SupabaseServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Error interno al eliminar el pedido en Supabase." },
      { status: 500 }
    );
  }
}
