import { NextRequest, NextResponse, connection } from "next/server";
import { isValidUuid, VALID_ORDER_STATUSES } from "@/lib/validation";
import { getIntegratedOrders } from "@/services/crossSyncService";
import {
  isSupabaseAdminConfigured,
  toSafeSupabaseErrorMessage,
} from "@/services/supabaseService";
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
  const technique = searchParams.get("technique")?.trim() || undefined;
  const q = searchParams.get("q")?.trim() || undefined;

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
    const result = await getIntegratedOrders({
      status: rawStatus as OrderStatus | undefined,
      clientId,
      technique,
      q,
    });

    return NextResponse.json(
      {
        count: result.items.length,
        items: result.items,
        warnings: result.warnings,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: toSafeSupabaseErrorMessage(
          error,
          "No se pudo generar la vista integrada entre Supabase y MongoDB Atlas."
        ),
      },
      { status: 500 }
    );
  }
}
