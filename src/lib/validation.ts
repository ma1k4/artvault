import { ObjectId } from "mongodb";
import type {
  ArtworkInput,
  ArtworkNoteInput,
  ArtworkVisualStyle,
  FlexibleAttributeValue,
  NoteType,
} from "@/types/artwork";
import type { ClientInput, OrderInput, OrderStatus } from "@/types/commerce";

const VALID_NOTE_TYPES: NoteType[] = ["creative-note", "inquiry", "review"];
export const VALID_ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "paid",
  "shipped",
  "cancelled",
];
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_VISUAL_STYLES: ArtworkVisualStyle[] = [
  "horizon",
  "geometry",
  "botanical",
  "nocturne",
  "terracotta",
  "coastal",
];

export function isValidMongoId(id: string): boolean {
  if (typeof id !== "string") return false;
  const trimmed = id.trim();
  return /^[a-f0-9]{24}$/i.test(trimmed) && ObjectId.isValid(trimmed);
}

function sanitizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeTags(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    )
  );
}

function sanitizeStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return items.length > 0 ? items : undefined;
}

function sanitizeFlexibleAttributes(
  value: unknown
): Record<string, FlexibleAttributeValue> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, FlexibleAttributeValue> = {};
  for (const [rawKey, rawVal] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key) continue;
    if (
      typeof rawVal === "string" ||
      typeof rawVal === "boolean" ||
      (typeof rawVal === "number" && Number.isFinite(rawVal))
    ) {
      result[key] = typeof rawVal === "string" ? rawVal.trim() : rawVal;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function isValidImageUrl(url: string): boolean {
  if (url === "") return true;
  if (url.startsWith("/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function validateCreateArtwork(
  body: unknown
): { ok: true; data: ArtworkInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de la obra es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const title = sanitizeOptionalString(raw.title);
  const artist = sanitizeOptionalString(raw.artist);
  const description = sanitizeOptionalString(raw.description);
  const technique = sanitizeOptionalString(raw.technique);
  const dimensions = sanitizeOptionalString(raw.dimensions);

  if (!title) return { ok: false, error: "El campo 'title' es obligatorio." };
  if (!artist) return { ok: false, error: "El campo 'artist' es obligatorio." };
  if (!description) {
    return { ok: false, error: "El campo 'description' es obligatorio." };
  }
  if (!technique) {
    return { ok: false, error: "El campo 'technique' es obligatorio." };
  }
  if (!dimensions) {
    return { ok: false, error: "El campo 'dimensions' es obligatorio." };
  }

  const price = typeof raw.price === "number" ? raw.price : Number(raw.price);
  if (!Number.isFinite(price) || price <= 0) {
    return {
      ok: false,
      error: "El campo 'price' debe ser un número positivo mayor a 0.",
    };
  }

  if (typeof raw.available !== "boolean") {
    return {
      ok: false,
      error: "El campo 'available' debe ser booleano (true o false).",
    };
  }

  const imageUrl = typeof raw.imageUrl === "string" ? raw.imageUrl.trim() : "";
  if (!isValidImageUrl(imageUrl)) {
    return {
      ok: false,
      error: "El campo 'imageUrl' debe ser una URL HTTP/HTTPS válida o vacía.",
    };
  }

  let year: number | undefined;
  if (raw.year !== undefined && raw.year !== null && raw.year !== "") {
    const parsedYear = Number(raw.year);
    if (
      !Number.isInteger(parsedYear) ||
      parsedYear < 1000 ||
      parsedYear > 2100
    ) {
      return {
        ok: false,
        error: "El campo 'year' debe ser un año entero válido.",
      };
    }
    year = parsedYear;
  }

  const visualStyle =
    typeof raw.visualStyle === "string" &&
    VALID_VISUAL_STYLES.includes(raw.visualStyle as ArtworkVisualStyle)
      ? (raw.visualStyle as ArtworkVisualStyle)
      : undefined;

  return {
    ok: true,
    data: {
      title,
      artist,
      description,
      price,
      available: raw.available,
      technique,
      dimensions,
      imageUrl,
      tags: sanitizeTags(raw.tags) ?? [],
      catalogCode: sanitizeOptionalString(raw.catalogCode),
      year,
      mediumSupport: sanitizeOptionalString(raw.mediumSupport),
      framed: typeof raw.framed === "boolean" ? raw.framed : undefined,
      colorPalette: sanitizeStringArray(raw.colorPalette),
      provenance: sanitizeOptionalString(raw.provenance),
      artistOrigin: sanitizeOptionalString(raw.artistOrigin),
      visualStyle,
      featured: typeof raw.featured === "boolean" ? raw.featured : undefined,
      customAttributes: sanitizeFlexibleAttributes(raw.customAttributes),
    },
  };
}

export function validateUpdateArtwork(
  body: unknown
): { ok: true; data: Partial<ArtworkInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de actualización es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const data: Partial<ArtworkInput> = {};

  if ("title" in raw) {
    const title = sanitizeOptionalString(raw.title);
    if (!title) return { ok: false, error: "El campo 'title' no puede estar vacío." };
    data.title = title;
  }
  if ("artist" in raw) {
    const artist = sanitizeOptionalString(raw.artist);
    if (!artist) return { ok: false, error: "El campo 'artist' no puede estar vacío." };
    data.artist = artist;
  }
  if ("description" in raw) {
    const description = sanitizeOptionalString(raw.description);
    if (!description) {
      return { ok: false, error: "El campo 'description' no puede estar vacío." };
    }
    data.description = description;
  }
  if ("technique" in raw) {
    const technique = sanitizeOptionalString(raw.technique);
    if (!technique) {
      return { ok: false, error: "El campo 'technique' no puede estar vacío." };
    }
    data.technique = technique;
  }
  if ("dimensions" in raw) {
    const dimensions = sanitizeOptionalString(raw.dimensions);
    if (!dimensions) {
      return { ok: false, error: "El campo 'dimensions' no puede estar vacío." };
    }
    data.dimensions = dimensions;
  }
  if ("price" in raw) {
    const price = typeof raw.price === "number" ? raw.price : Number(raw.price);
    if (!Number.isFinite(price) || price <= 0) {
      return {
        ok: false,
        error: "El campo 'price' debe ser un número positivo mayor a 0.",
      };
    }
    data.price = price;
  }
  if ("available" in raw) {
    if (typeof raw.available !== "boolean") {
      return { ok: false, error: "El campo 'available' debe ser booleano." };
    }
    data.available = raw.available;
  }
  if ("imageUrl" in raw) {
    const imageUrl = typeof raw.imageUrl === "string" ? raw.imageUrl.trim() : "";
    if (!isValidImageUrl(imageUrl)) {
      return {
        ok: false,
        error: "El campo 'imageUrl' debe ser una URL HTTP/HTTPS válida o vacía.",
      };
    }
    data.imageUrl = imageUrl;
  }
  if ("tags" in raw) {
    if (!Array.isArray(raw.tags)) {
      return { ok: false, error: "El campo 'tags' debe ser un arreglo de strings." };
    }
    data.tags = sanitizeTags(raw.tags) ?? [];
  }
  if ("catalogCode" in raw) {
    data.catalogCode = sanitizeOptionalString(raw.catalogCode);
  }
  if ("year" in raw) {
    if (raw.year === null || raw.year === "") {
      data.year = undefined;
    } else {
      const parsedYear = Number(raw.year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1000 || parsedYear > 2100) {
        return { ok: false, error: "El campo 'year' debe ser un año entero válido." };
      }
      data.year = parsedYear;
    }
  }
  if ("mediumSupport" in raw) {
    data.mediumSupport = sanitizeOptionalString(raw.mediumSupport);
  }
  if ("framed" in raw) {
    if (typeof raw.framed !== "boolean") {
      return { ok: false, error: "El campo 'framed' debe ser booleano." };
    }
    data.framed = raw.framed;
  }
  if ("colorPalette" in raw) {
    data.colorPalette = sanitizeStringArray(raw.colorPalette) ?? [];
  }
  if ("provenance" in raw) {
    data.provenance = sanitizeOptionalString(raw.provenance);
  }
  if ("artistOrigin" in raw) {
    data.artistOrigin = sanitizeOptionalString(raw.artistOrigin);
  }
  if ("featured" in raw && typeof raw.featured === "boolean") {
    data.featured = raw.featured;
  }
  if ("customAttributes" in raw) {
    data.customAttributes = sanitizeFlexibleAttributes(raw.customAttributes) ?? {};
  }

  if (Object.keys(data).length === 0) {
    return {
      ok: false,
      error: "No se proporcionaron campos válidos para actualizar.",
    };
  }

  return { ok: true, data };
}

export function validateCreateNote(
  body: unknown
): { ok: true; data: ArtworkNoteInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de la nota es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const artworkId = sanitizeOptionalString(raw.artworkId);
  const author = sanitizeOptionalString(raw.author);
  const content = sanitizeOptionalString(raw.content);
  const noteType = raw.noteType;

  if (!artworkId || !isValidMongoId(artworkId)) {
    return {
      ok: false,
      error: "El campo 'artworkId' debe ser un ObjectId válido de MongoDB.",
    };
  }
  if (!author) {
    return { ok: false, error: "El campo 'author' es obligatorio." };
  }
  if (
    typeof noteType !== "string" ||
    !VALID_NOTE_TYPES.includes(noteType as NoteType)
  ) {
    return {
      ok: false,
      error:
        "El campo 'noteType' debe ser 'creative-note', 'inquiry' o 'review'.",
    };
  }
  if (!content) {
    return { ok: false, error: "El campo 'content' es obligatorio." };
  }

  return {
    ok: true,
    data: {
      artworkId,
      author,
      noteType: noteType as NoteType,
      content,
      metadata: sanitizeFlexibleAttributes(raw.metadata),
    },
  };
}

export function validateUpdateNote(
  body: unknown
):
  | { ok: true; data: Partial<Omit<ArtworkNoteInput, "artworkId">> }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de actualización es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const data: Partial<Omit<ArtworkNoteInput, "artworkId">> = {};

  if ("author" in raw) {
    const author = sanitizeOptionalString(raw.author);
    if (!author) return { ok: false, error: "El campo 'author' no puede estar vacío." };
    data.author = author;
  }
  if ("noteType" in raw) {
    if (
      typeof raw.noteType !== "string" ||
      !VALID_NOTE_TYPES.includes(raw.noteType as NoteType)
    ) {
      return {
        ok: false,
        error:
          "El campo 'noteType' debe ser 'creative-note', 'inquiry' o 'review'.",
      };
    }
    data.noteType = raw.noteType as NoteType;
  }
  if ("content" in raw) {
    const content = sanitizeOptionalString(raw.content);
    if (!content) {
      return { ok: false, error: "El campo 'content' no puede estar vacío." };
    }
    data.content = content;
  }
  if ("metadata" in raw) {
    data.metadata = sanitizeFlexibleAttributes(raw.metadata) ?? {};
  }

  if (Object.keys(data).length === 0) {
    return {
      ok: false,
      error: "No se proporcionaron campos válidos para actualizar la nota.",
    };
  }

  return { ok: true, data };
}

// ============================================================================
// Validadores para Supabase (`clients` y `orders`)
// ============================================================================

export function isValidUuid(id: string): boolean {
  return typeof id === "string" && UUID_REGEX.test(id.trim());
}

export function validateCreateClient(
  body: unknown
): { ok: true; data: ClientInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON del cliente es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const fullName = sanitizeOptionalString(raw.full_name);
  const email = sanitizeOptionalString(raw.email)?.toLowerCase();
  const phone = typeof raw.phone === "string" ? raw.phone.trim() : "";
  const shippingAddress =
    typeof raw.shipping_address === "string" ? raw.shipping_address.trim() : "";

  if (!fullName) {
    return { ok: false, error: "El campo 'full_name' es obligatorio." };
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    return {
      ok: false,
      error: "El campo 'email' debe tener un formato de correo válido.",
    };
  }

  return {
    ok: true,
    data: {
      full_name: fullName,
      email,
      phone,
      shipping_address: shippingAddress,
    },
  };
}

export function validateUpdateClient(
  body: unknown
): { ok: true; data: Partial<ClientInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de actualización es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const data: Partial<ClientInput> = {};

  if ("full_name" in raw) {
    const fullName = sanitizeOptionalString(raw.full_name);
    if (!fullName) {
      return { ok: false, error: "El campo 'full_name' no puede estar vacío." };
    }
    data.full_name = fullName;
  }

  if ("email" in raw) {
    const email = sanitizeOptionalString(raw.email)?.toLowerCase();
    if (!email || !EMAIL_REGEX.test(email)) {
      return {
        ok: false,
        error: "El campo 'email' debe tener un formato de correo válido.",
      };
    }
    data.email = email;
  }

  if ("phone" in raw) {
    if (typeof raw.phone !== "string") {
      return { ok: false, error: "El campo 'phone' debe ser texto." };
    }
    data.phone = raw.phone.trim();
  }

  if ("shipping_address" in raw) {
    if (typeof raw.shipping_address !== "string") {
      return {
        ok: false,
        error: "El campo 'shipping_address' debe ser texto.",
      };
    }
    data.shipping_address = raw.shipping_address.trim();
  }

  if (Object.keys(data).length === 0) {
    return {
      ok: false,
      error: "No se proporcionaron campos válidos para actualizar el cliente.",
    };
  }

  return { ok: true, data };
}

export function validateCreateOrder(
  body: unknown
): { ok: true; data: OrderInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON del pedido es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const clientId = sanitizeOptionalString(raw.client_id);
  const artworkMongoId = sanitizeOptionalString(raw.artwork_mongo_id);
  const artworkTitleSnapshot = sanitizeOptionalString(
    raw.artwork_title_snapshot
  );
  const notes = typeof raw.notes === "string" ? raw.notes.trim() : "";

  if (!clientId || !isValidUuid(clientId)) {
    return {
      ok: false,
      error: "El campo 'client_id' debe ser un UUID válido de Supabase.",
    };
  }
  if (!artworkMongoId) {
    return {
      ok: false,
      error: "El campo 'artwork_mongo_id' es obligatorio.",
    };
  }
  if (!artworkTitleSnapshot) {
    return {
      ok: false,
      error: "El campo 'artwork_title_snapshot' es obligatorio.",
    };
  }

  const totalAmount =
    typeof raw.total_amount === "number"
      ? raw.total_amount
      : Number(raw.total_amount);
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    return {
      ok: false,
      error: "El campo 'total_amount' debe ser un monto numérico mayor o igual a 0.",
    };
  }

  let status: OrderStatus = "pending";
  if (raw.status !== undefined) {
    if (
      typeof raw.status !== "string" ||
      !VALID_ORDER_STATUSES.includes(raw.status as OrderStatus)
    ) {
      return {
        ok: false,
        error:
          "El campo 'status' debe ser 'pending', 'paid', 'shipped' o 'cancelled'.",
      };
    }
    status = raw.status as OrderStatus;
  }

  return {
    ok: true,
    data: {
      client_id: clientId,
      artwork_mongo_id: artworkMongoId,
      artwork_title_snapshot: artworkTitleSnapshot,
      total_amount: Number(totalAmount.toFixed(2)),
      status,
      notes,
    },
  };
}

export function validateUpdateOrder(
  body: unknown
): { ok: true; data: Partial<OrderInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "El cuerpo JSON de actualización es inválido." };
  }

  const raw = body as Record<string, unknown>;
  const data: Partial<OrderInput> = {};

  if ("client_id" in raw) {
    const clientId = sanitizeOptionalString(raw.client_id);
    if (!clientId || !isValidUuid(clientId)) {
      return {
        ok: false,
        error: "El campo 'client_id' debe ser un UUID válido.",
      };
    }
    data.client_id = clientId;
  }

  if ("artwork_mongo_id" in raw) {
    const artworkMongoId = sanitizeOptionalString(raw.artwork_mongo_id);
    if (!artworkMongoId) {
      return {
        ok: false,
        error: "El campo 'artwork_mongo_id' no puede estar vacío.",
      };
    }
    data.artwork_mongo_id = artworkMongoId;
  }

  if ("artwork_title_snapshot" in raw) {
    const title = sanitizeOptionalString(raw.artwork_title_snapshot);
    if (!title) {
      return {
        ok: false,
        error: "El campo 'artwork_title_snapshot' no puede estar vacío.",
      };
    }
    data.artwork_title_snapshot = title;
  }

  if ("total_amount" in raw) {
    const totalAmount =
      typeof raw.total_amount === "number"
        ? raw.total_amount
        : Number(raw.total_amount);
    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      return {
        ok: false,
        error: "El campo 'total_amount' debe ser un monto mayor o igual a 0.",
      };
    }
    data.total_amount = Number(totalAmount.toFixed(2));
  }

  if ("status" in raw) {
    if (
      typeof raw.status !== "string" ||
      !VALID_ORDER_STATUSES.includes(raw.status as OrderStatus)
    ) {
      return {
        ok: false,
        error:
          "El campo 'status' debe ser 'pending', 'paid', 'shipped' o 'cancelled'.",
      };
    }
    data.status = raw.status as OrderStatus;
  }

  if ("notes" in raw) {
    if (typeof raw.notes !== "string") {
      return { ok: false, error: "El campo 'notes' debe ser texto." };
    }
    data.notes = raw.notes.trim();
  }

  if (Object.keys(data).length === 0) {
    return {
      ok: false,
      error: "No se proporcionaron campos válidos para actualizar el pedido.",
    };
  }

  return { ok: true, data };
}
