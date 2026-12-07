import { Db, Filter, MongoClient, MongoClientOptions, ObjectId, WithId } from "mongodb";
import type {
  Artwork,
  ArtworkInput,
  ArtworkNote,
  ArtworkNoteInput,
  NoteType,
} from "@/types/artwork";
import type { EnvVarStatus, MongoHealthDetail } from "@/types/health";

/**
 * Caché global del cliente MongoDB para entornos serverless (Vercel)
 * y recargas en caliente (HMR) durante el desarrollo.
 * Evita abrir múltiples conexiones concurrentes o duplicadas entre invocaciones.
 */
interface MongoGlobalCache {
  client: MongoClient | null;
  promise: Promise<MongoClient> | null;
}

declare global {
  var __artvaultMongoCache: MongoGlobalCache | undefined;
}

const globalForMongo = globalThis as typeof globalThis & {
  __artvaultMongoCache?: MongoGlobalCache;
};

const mongoCache: MongoGlobalCache =
  globalForMongo.__artvaultMongoCache ?? {
    client: null,
    promise: null,
  };

if (!globalForMongo.__artvaultMongoCache) {
  globalForMongo.__artvaultMongoCache = mongoCache;
}

const SERVERLESS_MONGO_OPTIONS: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 30_000,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 5_000,
  socketTimeoutMS: 10_000,
};

const ARTWORKS_COLLECTION = "artworks";
const NOTES_COLLECTION = "artwork_notes";

type ArtworkDocument = Omit<Artwork, "id">;
type ArtworkNoteDocument = Omit<ArtworkNote, "id">;

export interface ArtworkListFilter {
  q?: string;
  technique?: string;
  available?: boolean;
  tag?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface ArtworkNoteListFilter {
  artworkId?: string;
  noteType?: NoteType;
}

function getMongoConfig() {
  const uri = process.env.MONGODB_URI?.trim() || "";
  const dbName = process.env.MONGODB_DB?.trim() || "";

  return { uri, dbName };
}

export function getMongoEnvStatus(): EnvVarStatus[] {
  const { uri, dbName } = getMongoConfig();
  return [
    { key: "MONGODB_URI", configured: uri.length > 0, scope: "server" },
    { key: "MONGODB_DB", configured: dbName.length > 0, scope: "server" },
  ];
}

export function isMongoConfigured(): boolean {
  const { uri, dbName } = getMongoConfig();
  return uri.length > 0 && dbName.length > 0;
}

/**
 * Retorna una instancia única y cacheada de MongoClient.
 * Si hay una conexión en curso, reutiliza la misma promesa para evitar race conditions.
 */
export async function getMongoClient(): Promise<MongoClient> {
  const { uri } = getMongoConfig();

  if (!uri) {
    throw new Error(
      "MONGODB_URI no está configurada en las variables de entorno."
    );
  }

  if (mongoCache.client) {
    return mongoCache.client;
  }

  if (!mongoCache.promise) {
    const client = new MongoClient(uri, SERVERLESS_MONGO_OPTIONS);
    mongoCache.promise = client
      .connect()
      .then((connectedClient) => {
        mongoCache.client = connectedClient;
        return connectedClient;
      })
      .catch((error) => {
        mongoCache.client = null;
        mongoCache.promise = null;
        throw error;
      });
  }

  return mongoCache.promise;
}

/**
 * Obtiene la base de datos configurada en MONGODB_DB reutilizando el cliente cacheado.
 */
export async function getMongoDatabase(): Promise<Db> {
  const { dbName } = getMongoConfig();

  if (!dbName) {
    throw new Error(
      "MONGODB_DB no está configurada en las variables de entorno."
    );
  }

  const client = await getMongoClient();
  return client.db(dbName);
}

/**
 * Verifica el estado real de conexión con MongoDB Atlas ejecutando un ping administrativo.
 */
export async function checkMongoHealth(): Promise<MongoHealthDetail> {
  const checkedAt = new Date().toISOString();
  const envVars = getMongoEnvStatus();
  const { uri, dbName } = getMongoConfig();

  if (!uri || !dbName) {
    const missing = envVars
      .filter((item) => !item.configured)
      .map((item) => item.key)
      .join(", ");

    return {
      service: "mongodb",
      label: "MongoDB Atlas",
      status: "unconfigured",
      latencyMs: null,
      databaseName: dbName || null,
      cacheActive: Boolean(mongoCache.client),
      message: `Variables pendientes de configurar: ${missing}.`,
      envVars,
      checkedAt,
    };
  }

  const startedAt = Date.now();
  try {
    const db = await getMongoDatabase();
    await db.command({ ping: 1 });
    const latencyMs = Date.now() - startedAt;

    return {
      service: "mongodb",
      label: "MongoDB Atlas",
      status: "connected",
      latencyMs,
      databaseName: db.databaseName,
      cacheActive: Boolean(mongoCache.client),
      message:
        "Conexión verificada mediante ping; caché global de cliente activa para entorno serverless.",
      envVars,
      checkedAt,
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const message =
      error instanceof Error
        ? error.message
        : "Error desconocido al conectar con MongoDB Atlas.";

    return {
      service: "mongodb",
      label: "MongoDB Atlas",
      status: "error",
      latencyMs,
      databaseName: dbName,
      cacheActive: Boolean(mongoCache.client),
      message,
      envVars,
      checkedAt,
    };
  }
}

function serializeArtwork(doc: WithId<ArtworkDocument>): Artwork {
  const { _id, ...rest } = doc;
  return {
    id: _id.toHexString(),
    ...rest,
    imageUrl: rest.imageUrl ?? "",
    tags: Array.isArray(rest.tags) ? rest.tags : [],
  };
}

function serializeArtworkNote(doc: WithId<ArtworkNoteDocument>): ArtworkNote {
  const { _id, ...rest } = doc;
  return {
    id: _id.toHexString(),
    ...rest,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ============================================================================
// CRUD de obras (`artworks`)
// ============================================================================

export async function listArtworksFromMongo(
  filter: ArtworkListFilter = {}
): Promise<Artwork[] | null> {
  if (!isMongoConfigured()) {
    return null;
  }

  const db = await getMongoDatabase();
  const query: Filter<ArtworkDocument> = {};

  if (filter.q) {
    const regex = new RegExp(escapeRegex(filter.q.trim()), "i");
    query.$or = [
      { title: regex },
      { artist: regex },
      { description: regex },
      { technique: regex },
      { tags: regex },
      { catalogCode: regex },
    ];
  }

  if (filter.technique) {
    query.technique = filter.technique;
  }

  if (typeof filter.available === "boolean") {
    query.available = filter.available;
  }

  if (filter.tag) {
    query.tags = filter.tag;
  }

  if (
    typeof filter.minPrice === "number" ||
    typeof filter.maxPrice === "number"
  ) {
    query.price = {};
    if (typeof filter.minPrice === "number") {
      query.price.$gte = filter.minPrice;
    }
    if (typeof filter.maxPrice === "number") {
      query.price.$lte = filter.maxPrice;
    }
  }

  const documents = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .find(query)
    .sort({ featured: -1, createdAt: -1, _id: -1 })
    .toArray();

  return documents.map(serializeArtwork);
}

export async function getArtworkByIdFromMongo(
  id: string
): Promise<Artwork | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const db = await getMongoDatabase();
  const doc = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .findOne({ _id: new ObjectId(id) });

  return doc ? serializeArtwork(doc) : null;
}

export async function createArtworkInMongo(
  input: ArtworkInput
): Promise<Artwork> {
  const db = await getMongoDatabase();
  const now = new Date().toISOString();

  const document: ArtworkDocument = {
    ...input,
    imageUrl: input.imageUrl ?? "",
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now,
  };

  const result = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .insertOne(document);

  return {
    id: result.insertedId.toHexString(),
    ...document,
  };
}

export async function updateArtworkInMongo(
  id: string,
  input: Partial<ArtworkInput>
): Promise<Artwork | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const db = await getMongoDatabase();
  const now = new Date().toISOString();

  const updated = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          ...input,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

  return updated ? serializeArtwork(updated) : null;
}

/**
 * Elimina una obra por ID en `artworks` y limpia en cascada todas las notas
 * vinculadas en `artwork_notes` (`artworkId === id`) para evitar documentos huérfanos.
 */
export async function deleteArtworkInMongo(
  id: string
): Promise<{ deleted: boolean; deletedNotesCount: number }> {
  if (!ObjectId.isValid(id)) {
    return { deleted: false, deletedNotesCount: 0 };
  }

  const db = await getMongoDatabase();
  const artworkResult = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .deleteOne({ _id: new ObjectId(id) });

  if (artworkResult.deletedCount === 0) {
    return { deleted: false, deletedNotesCount: 0 };
  }

  const notesResult = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .deleteMany({ artworkId: id });

  return {
    deleted: true,
    deletedNotesCount: notesResult.deletedCount,
  };
}

// ============================================================================
// CRUD de notas y reseñas (`artwork_notes`)
// ============================================================================

export async function listArtworkNotesFromMongo(
  filter: ArtworkNoteListFilter = {}
): Promise<ArtworkNote[] | null> {
  if (!isMongoConfigured()) {
    return null;
  }

  const db = await getMongoDatabase();
  const query: Filter<ArtworkNoteDocument> = {};

  if (filter.artworkId) {
    query.artworkId = filter.artworkId;
  }
  if (filter.noteType) {
    query.noteType = filter.noteType;
  }

  const docs = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .find(query)
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  return docs.map(serializeArtworkNote);
}

export async function getArtworkNoteByIdFromMongo(
  id: string
): Promise<ArtworkNote | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const db = await getMongoDatabase();
  const doc = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .findOne({ _id: new ObjectId(id) });

  return doc ? serializeArtworkNote(doc) : null;
}

export async function createArtworkNoteInMongo(
  input: ArtworkNoteInput
): Promise<ArtworkNote | null> {
  if (!ObjectId.isValid(input.artworkId)) {
    return null;
  }

  const db = await getMongoDatabase();
  const parentArtwork = await db
    .collection<ArtworkDocument>(ARTWORKS_COLLECTION)
    .findOne(
      { _id: new ObjectId(input.artworkId) },
      { projection: { _id: 1 } }
    );

  if (!parentArtwork) {
    return null;
  }

  const now = new Date().toISOString();
  const document: ArtworkNoteDocument = {
    artworkId: input.artworkId,
    author: input.author,
    noteType: input.noteType,
    content: input.content,
    metadata: input.metadata,
    createdAt: now,
    updatedAt: now,
  };

  const result = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .insertOne(document);

  return {
    id: result.insertedId.toHexString(),
    ...document,
  };
}

export async function updateArtworkNoteInMongo(
  id: string,
  input: Partial<Omit<ArtworkNoteInput, "artworkId">>
): Promise<ArtworkNote | null> {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const db = await getMongoDatabase();
  const updated = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          ...input,
          updatedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after" }
    );

  return updated ? serializeArtworkNote(updated) : null;
}

export async function deleteArtworkNoteInMongo(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) {
    return false;
  }

  const db = await getMongoDatabase();
  const result = await db
    .collection<ArtworkNoteDocument>(NOTES_COLLECTION)
    .deleteOne({ _id: new ObjectId(id) });

  return result.deletedCount > 0;
}
