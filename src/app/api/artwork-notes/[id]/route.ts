import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { isValidMongoId, validateUpdateNote } from "@/lib/validation";
import {
  deleteArtworkNoteInMongo,
  getArtworkNoteByIdFromMongo,
  isMongoConfigured,
  updateArtworkNoteInMongo,
} from "@/services/mongoService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;

  if (!isValidMongoId(id)) {
    return NextResponse.json(
      { error: "El identificador de nota no es un ObjectId válido." },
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
    const note = await getArtworkNoteByIdFromMongo(id);
    if (!note) {
      return NextResponse.json(
        { error: "Nota no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { note },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Error interno al consultar la nota en MongoDB Atlas." },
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
      { error: "El identificador de nota no es un ObjectId válido." },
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

  const validation = validateUpdateNote(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const note = await updateArtworkNoteInMongo(id, validation.data);
    if (!note) {
      return NextResponse.json(
        { error: "Nota no encontrada para actualizar." },
        { status: 404 }
      );
    }

    return NextResponse.json({ note }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Error interno al actualizar la nota en MongoDB Atlas." },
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
      { error: "El identificador de nota no es un ObjectId válido." },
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
    const deleted = await deleteArtworkNoteInMongo(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Nota no encontrada para eliminar." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Error interno al eliminar la nota en MongoDB Atlas." },
      { status: 500 }
    );
  }
}
