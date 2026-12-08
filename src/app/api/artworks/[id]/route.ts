import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { isValidMongoId, validateUpdateArtwork } from "@/lib/validation";
import {
  deleteArtworkInMongo,
  getArtworkByIdFromMongo,
  isMongoConfigured,
  updateArtworkInMongo,
} from "@/services/mongoService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;

  if (!isValidMongoId(id)) {
    return NextResponse.json(
      { error: "El identificador de obra no es un ObjectId válido." },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "MongoDB Atlas no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    const artwork = await getArtworkByIdFromMongo(id);
    if (!artwork) {
      return NextResponse.json(
        { error: "Obra no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { artwork },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Error interno al consultar la obra en MongoDB Atlas." },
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

  if (!isValidMongoId(id)) {
    return NextResponse.json(
      { error: "El identificador de obra no es un ObjectId válido." },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "MongoDB Atlas no está configurado en el servidor." },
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

  const validation = validateUpdateArtwork(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const artwork = await updateArtworkInMongo(id, validation.data);
    if (!artwork) {
      return NextResponse.json(
        { error: "Obra no encontrada para actualizar." },
        { status: 404 }
      );
    }

    return NextResponse.json({ artwork }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Error interno al actualizar la obra en MongoDB Atlas." },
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

  if (!isValidMongoId(id)) {
    return NextResponse.json(
      { error: "El identificador de obra no es un ObjectId válido." },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "MongoDB Atlas no está configurado en el servidor." },
      { status: 500 }
    );
  }

  try {
    const result = await deleteArtworkInMongo(id);
    if (!result.deleted) {
      return NextResponse.json(
        { error: "Obra no encontrada para eliminar." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        deleted: true,
        id,
        deletedNotesCount: result.deletedNotesCount,
        cascadePolicy:
          "Las notas asociadas en artwork_notes fueron eliminadas automáticamente.",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Error interno al eliminar la obra en MongoDB Atlas." },
      { status: 500 }
    );
  }
}
