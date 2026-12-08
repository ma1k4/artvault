import { NextRequest, NextResponse, connection } from "next/server";
import { requireAdminSession } from "@/lib/adminAuth";
import { isValidMongoId, validateCreateNote } from "@/lib/validation";
import {
  createArtworkNoteInMongo,
  isMongoConfigured,
  listArtworkNotesFromMongo,
} from "@/services/mongoService";
import type { NoteType } from "@/types/artwork";

const VALID_NOTE_TYPES: NoteType[] = ["creative-note", "inquiry", "review"];

export async function GET(request: NextRequest) {
  await connection();

  const { searchParams } = request.nextUrl;
  const artworkId = searchParams.get("artworkId")?.trim() || undefined;
  const rawNoteType = searchParams.get("noteType")?.trim() || undefined;

  if (artworkId && !isValidMongoId(artworkId)) {
    return NextResponse.json(
      { error: "El parámetro 'artworkId' no es un ObjectId válido." },
      { status: 400 }
    );
  }

  if (
    rawNoteType &&
    !VALID_NOTE_TYPES.includes(rawNoteType as NoteType)
  ) {
    return NextResponse.json(
      {
        error:
          "El parámetro 'noteType' debe ser 'creative-note', 'inquiry' o 'review'.",
      },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      {
        source: "unconfigured",
        count: 0,
        notes: [],
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  try {
    const notes =
      (await listArtworkNotesFromMongo({
        artworkId,
        noteType: rawNoteType as NoteType | undefined,
      })) ?? [];

    return NextResponse.json(
      {
        source: "mongodb",
        count: notes.length,
        notes,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Error interno al consultar las notas en MongoDB Atlas." },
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
          "MongoDB Atlas no está configurado. Define MONGODB_URI y MONGODB_DB para crear notas.",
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

  const validation = validateCreateNote(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const note = await createArtworkNoteInMongo(validation.data);
    if (!note) {
      return NextResponse.json(
        { error: "La obra referenciada por 'artworkId' no existe." },
        { status: 404 }
      );
    }

    return NextResponse.json({ note }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Error interno al guardar la nota en MongoDB Atlas." },
      { status: 500 }
    );
  }
}
