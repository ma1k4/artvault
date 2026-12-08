import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { validateCreateClient } from "@/lib/validation";
import {
  createClientRecord,
  isSupabaseAdminConfigured,
  listClients,
  SupabaseServiceError,
  toSafeSupabaseErrorMessage,
} from "@/services/supabaseService";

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

  const q = request.nextUrl.searchParams.get("q")?.trim() || undefined;

  try {
    const clients = await listClients(q);
    return NextResponse.json(
      { count: clients.length, clients },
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
          "Error interno al consultar los clientes en Supabase."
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
          "Supabase no está configurado. Completa las variables de entorno para crear clientes.",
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

  const validation = validateCreateClient(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const client = await createClientRecord(validation.data);
    return NextResponse.json({ client }, { status: 201 });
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
          "Error interno al registrar el cliente en Supabase."
        ),
      },
      { status: 500 }
    );
  }
}
