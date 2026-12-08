import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { isValidUuid, validateUpdateClient } from "@/lib/validation";
import {
  deleteClientRecord,
  getClientById,
  isSupabaseAdminConfigured,
  SupabaseServiceError,
  toSafeSupabaseErrorMessage,
  updateClientRecord,
} from "@/services/supabaseService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;

  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "El identificador de cliente no es un UUID válido." },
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
    const client = await getClientById(id);
    if (!client) {
      return NextResponse.json(
        { error: "Cliente no encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { client },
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
          "Error interno al procesar el cliente en Supabase."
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
      { error: "El identificador de cliente no es un UUID válido." },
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

  const validation = validateUpdateClient(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const client = await updateClientRecord(id, validation.data);
    if (!client) {
      return NextResponse.json(
        { error: "Cliente no encontrado para actualizar." },
        { status: 404 }
      );
    }

    return NextResponse.json({ client }, { status: 200 });
  } catch (error) {
    if (error instanceof SupabaseServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Error interno al actualizar el cliente en Supabase." },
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
      { error: "El identificador de cliente no es un UUID válido." },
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
    const deleted = await deleteClientRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Cliente no encontrado para eliminar." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        deleted: true,
        id,
        cascadePolicy:
          "Los pedidos asociados en 'orders' se eliminan automáticamente mediante ON DELETE CASCADE.",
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
      { error: "Error interno al eliminar el cliente en Supabase." },
      { status: 500 }
    );
  }
}
