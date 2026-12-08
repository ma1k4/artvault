import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import type { Client, ClientInput, Order, OrderInput, OrderStatus } from "@/types/commerce";
import type { EnvVarStatus, SupabaseHealthDetail } from "@/types/health";

/**
 * Caché global para reutilizar instancias de Supabase en funciones serverless.
 */
interface SupabaseGlobalCache {
  anonClient: SupabaseClient | null;
  adminClient: SupabaseClient | null;
  cachedUrl: string | null;
}

declare global {
  var __artvaultSupabaseCache: SupabaseGlobalCache | undefined;
}

const globalForSupabase = globalThis as typeof globalThis & {
  __artvaultSupabaseCache?: SupabaseGlobalCache;
};

const supabaseCache: SupabaseGlobalCache =
  globalForSupabase.__artvaultSupabaseCache ?? {
    anonClient: null,
    adminClient: null,
    cachedUrl: null,
  };

if (!globalForSupabase.__artvaultSupabaseCache) {
  globalForSupabase.__artvaultSupabaseCache = supabaseCache;
}

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  return { url, anonKey, serviceRoleKey };
}

function extractProjectHost(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).host;
  } catch {
    return null;
  }
}

function isValidHttpUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getSupabaseEnvStatus(): EnvVarStatus[] {
  const { url, anonKey, serviceRoleKey } = getSupabaseConfig();
  return [
    {
      key: "NEXT_PUBLIC_SUPABASE_URL",
      configured: url.length > 0,
      scope: "public",
    },
    {
      key: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      configured: anonKey.length > 0,
      scope: "public",
    },
    {
      key: "SUPABASE_SERVICE_ROLE_KEY",
      configured: serviceRoleKey.length > 0,
      scope: "server",
    },
  ];
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey, serviceRoleKey } = getSupabaseConfig();
  return (
    url.length > 0 &&
    anonKey.length > 0 &&
    serviceRoleKey.length > 0
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const { url, serviceRoleKey } = getSupabaseConfig();
  return isValidHttpUrl(url) && serviceRoleKey.length > 0;
}

export function toSafeSupabaseErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof SupabaseServiceError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    // Evita exponer URLs completas o llaves en mensajes de error
    return error.message
      .replace(/https?:\/\/[^\s]+/gi, "[supabase-url]")
      .slice(0, 240);
  }
  return fallback;
}

function resetCacheIfUrlChanged(currentUrl: string) {
  if (supabaseCache.cachedUrl !== currentUrl) {
    supabaseCache.anonClient = null;
    supabaseCache.adminClient = null;
    supabaseCache.cachedUrl = currentUrl;
  }
}

/**
 * Retorna el cliente público de Supabase (anon key) para consultas autorizadas por RLS.
 */
export function getSupabaseAnonClient(): SupabaseClient {
  const { url, anonKey } = getSupabaseConfig();
  if (!isValidHttpUrl(url) || !anonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY no son válidas o faltan."
    );
  }

  resetCacheIfUrlChanged(url);

  if (!supabaseCache.anonClient) {
    supabaseCache.anonClient = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return supabaseCache.anonClient;
}

/**
 * Retorna el cliente administrativo de Supabase (service role key) exclusivamente para el servidor.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!isValidHttpUrl(url) || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no son válidas o faltan."
    );
  }

  resetCacheIfUrlChanged(url);

  if (!supabaseCache.adminClient) {
    supabaseCache.adminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      db: {
        schema: "public",
      },
    });
  }

  return supabaseCache.adminClient;
}

/**
 * Verifica conectividad, credenciales de servicio y disponibilidad del proyecto en Supabase.
 */
export async function checkSupabaseHealth(): Promise<SupabaseHealthDetail> {
  const checkedAt = new Date().toISOString();
  const envVars = getSupabaseEnvStatus();
  const { url, anonKey, serviceRoleKey } = getSupabaseConfig();
  const projectHost = extractProjectHost(url);

  if (!url || !anonKey || !serviceRoleKey) {
    const missing = envVars
      .filter((item) => !item.configured)
      .map((item) => item.key)
      .join(", ");

    return {
      service: "supabase",
      label: "Supabase (Auth & Storage)",
      status: "unconfigured",
      latencyMs: null,
      projectHost,
      adminClientReady: false,
      message: `Variables pendientes de configurar: ${missing}.`,
      envVars,
      checkedAt,
    };
  }

  if (!isValidHttpUrl(url)) {
    return {
      service: "supabase",
      label: "Supabase (Auth & Storage)",
      status: "error",
      latencyMs: null,
      projectHost: null,
      adminClientReady: false,
      message:
        "NEXT_PUBLIC_SUPABASE_URL no tiene un formato de URL HTTP/HTTPS válido.",
      envVars,
      checkedAt,
    };
  }

  const startedAt = Date.now();
  try {
    const adminClient = getSupabaseAdminClient();
    const anonClient = getSupabaseAnonClient();

    // Verifica autenticación administrativa (service role) y disponibilidad del endpoint REST/Storage.
    const [{ error: authError }, { error: storageError }] = await Promise.all([
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1 }),
      anonClient.storage.listBuckets(),
    ]);

    const latencyMs = Date.now() - startedAt;

    if (authError) {
      return {
        service: "supabase",
        label: "Supabase (Auth & Storage)",
        status: "error",
        latencyMs,
        projectHost,
        adminClientReady: false,
        message: `Error de autenticación en Supabase Admin: ${authError.message}`,
        envVars,
        checkedAt,
      };
    }

    // Si anon key es inválida, storage.listBuckets() puede fallar con 401/403 o mensaje de API key inválida,
    // mientras que una anon key válida sin buckets públicos simplemente retorna error RLS o [] sin error de API key.
    if (
      storageError &&
      /invalid api key|jwt|unauthorized/i.test(storageError.message)
    ) {
      return {
        service: "supabase",
        label: "Supabase (Auth & Storage)",
        status: "error",
        latencyMs,
        projectHost,
        adminClientReady: true,
        message: `Error al validar NEXT_PUBLIC_SUPABASE_ANON_KEY: ${storageError.message}`,
        envVars,
        checkedAt,
      };
    }

    return {
      service: "supabase",
      label: "Supabase (Auth & Storage)",
      status: "connected",
      latencyMs,
      projectHost,
      adminClientReady: true,
      message:
        "Conexión verificada con Supabase Auth Admin y cliente público.",
      envVars,
      checkedAt,
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const message =
      error instanceof Error
        ? error.message
        : "Error desconocido al conectar con Supabase.";

    return {
      service: "supabase",
      label: "Supabase (Auth & Storage)",
      status: "error",
      latencyMs,
      projectHost,
      adminClientReady: false,
      message,
      envVars,
      checkedAt,
    };
  }
}

export const PAINTINGS_BUCKET = "paintings";

/**
 * Sube una imagen de pintura al bucket `paintings` de Supabase Storage
 * utilizando el cliente administrativo del servidor y retorna su URL pública.
 */
export async function uploadPaintingToStorage(params: {
  fileBuffer: Buffer;
  fileName: string;
  contentType: string;
}): Promise<{ url: string; path: string; bucket: string }> {
  const adminClient = getSupabaseAdminClient();
  const safeBaseName = params.fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  const uniqueSuffix = Math.random().toString(36).slice(2, 8);
  const objectPath = `artworks/${Date.now()}-${uniqueSuffix}-${safeBaseName || "painting.jpg"}`;

  const { error: uploadError } = await adminClient.storage
    .from(PAINTINGS_BUCKET)
    .upload(objectPath, params.fileBuffer, {
      contentType: params.contentType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    throw new Error(
      `No se pudo subir la imagen al bucket '${PAINTINGS_BUCKET}': ${uploadError.message}`
    );
  }

  const { data: publicData } = adminClient.storage
    .from(PAINTINGS_BUCKET)
    .getPublicUrl(objectPath);

  if (!publicData?.publicUrl) {
    throw new Error("Supabase Storage no devolvió una URL pública válida.");
  }

  return {
    url: publicData.publicUrl,
    path: objectPath,
    bucket: PAINTINGS_BUCKET,
  };
}

// ============================================================================
// CRUD Relacional en PostgreSQL (`clients` y `orders`)
// ============================================================================

export class SupabaseServiceError extends Error {
  statusCode: 400 | 404 | 500;

  constructor(message: string, statusCode: 400 | 404 | 500 = 500) {
    super(message);
    this.name = "SupabaseServiceError";
    this.statusCode = statusCode;
  }
}

function mapPostgrestError(
  error: PostgrestError,
  fallbackMessage: string
): SupabaseServiceError {
  console.error("[ArtVault Supabase]", error.code ?? "NO_CODE", error.message);

  if (error.code === "23505") {
    return new SupabaseServiceError(
      "Ya existe un registro con ese identificador o correo electrónico único.",
      400
    );
  }
  if (error.code === "23503") {
    return new SupabaseServiceError(
      "El cliente asociado no existe en la base de datos.",
      404
    );
  }
  if (error.code === "22P02" || error.code === "23514" || error.code === "23502") {
    return new SupabaseServiceError(
      "Uno o más campos obligatorios faltan o no cumplen con el formato permitido.",
      400
    );
  }
  if (error.code === "PGRST116") {
    return new SupabaseServiceError(
      "Registro no encontrado en Supabase.",
      404
    );
  }
  if (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|schema cache/i.test(error.message)
  ) {
    return new SupabaseServiceError(
      "Las tablas 'clients' y 'orders' aún no existen en Supabase o no están en el caché de esquema. Ejecuta supabase/schema.sql en el SQL Editor.",
      500
    );
  }
  if (error.code === "42703" || error.code === "PGRST204") {
    return new SupabaseServiceError(
      `Las columnas de la tabla en Supabase no coinciden con el esquema esperado (${error.message}).`,
      500
    );
  }
  if (error.code === "42501" || error.code === "PGRST301") {
    return new SupabaseServiceError(
      "Credenciales o permisos insuficientes en Supabase para operar sobre la tabla (verifica SUPABASE_SERVICE_ROLE_KEY).",
      500
    );
  }
  const detail = error.code ? `[${error.code}] ${error.message}` : error.message;
  return new SupabaseServiceError(
    detail ? `${fallbackMessage} (${detail})` : fallbackMessage,
    500
  );
}

const CLIENT_BASE_SELECT =
  "id, full_name, email, phone, shipping_address, created_at";

export async function listClients(search?: string): Promise<Client[]> {
  const adminClient = getSupabaseAdminClient();
  let query = adminClient
    .from("clients")
    .select(CLIENT_BASE_SELECT)
    .order("created_at", { ascending: false });

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    query = query.or(`full_name.ilike.${term},email.ilike.${term}`);
  }

  const { data, error } = await query;
  if (error) {
    throw mapPostgrestError(error, "No se pudo consultar la tabla de clientes.");
  }

  return (data ?? []) as Client[];
}

export async function getClientById(id: string): Promise<Client | null> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("clients")
    .select(CLIENT_BASE_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "No se pudo consultar el cliente.");
  }

  return (data as Client | null) ?? null;
}

export async function createClientRecord(input: ClientInput): Promise<Client> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("clients")
    .insert({
      full_name: input.full_name,
      email: input.email,
      phone: input.phone,
      shipping_address: input.shipping_address,
    })
    .select(CLIENT_BASE_SELECT)
    .single();

  if (error) {
    throw mapPostgrestError(error, "No se pudo registrar el cliente.");
  }

  return data as Client;
}

export async function updateClientRecord(
  id: string,
  input: Partial<ClientInput>
): Promise<Client | null> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("clients")
    .update(input)
    .eq("id", id)
    .select(CLIENT_BASE_SELECT)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "No se pudo actualizar el cliente.");
  }

  return (data as Client | null) ?? null;
}

export async function deleteClientRecord(id: string): Promise<boolean> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("clients")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "No se pudo eliminar el cliente.");
  }

  return Boolean(data);
}

const ORDER_BASE_SELECT =
  "id, client_id, artwork_mongo_id, artwork_title_snapshot, total_amount, status, notes, created_at";

const ORDER_WITH_CLIENT_SELECT =
  `${ORDER_BASE_SELECT}, client:clients(id, full_name, email, phone)`;

async function hydrateOrderClients(rows: Order[]): Promise<Order[]> {
  if (rows.length === 0) return rows;
  const clientIds = Array.from(new Set(rows.map((r) => r.client_id)));
  const adminClient = getSupabaseAdminClient();
  const { data: clientsData } = await adminClient
    .from("clients")
    .select("id, full_name, email, phone")
    .in("id", clientIds);

  const clientMap = new Map<string, Order["client"]>();
  for (const c of clientsData ?? []) {
    clientMap.set(String(c.id), {
      id: String(c.id),
      full_name: String(c.full_name),
      email: String(c.email),
      phone: String(c.phone ?? ""),
    });
  }

  return rows.map((row) => ({
    ...row,
    client: clientMap.get(row.client_id) ?? null,
  }));
}

function normalizeOrderRow(row: Record<string, unknown>): Order {
  const rawClient = row.client;
  const normalizedClient = Array.isArray(rawClient)
    ? (rawClient[0] ?? null)
    : (rawClient ?? null);

  return {
    id: String(row.id),
    client_id: String(row.client_id),
    artwork_mongo_id: String(row.artwork_mongo_id),
    artwork_title_snapshot: String(row.artwork_title_snapshot),
    total_amount: Number(row.total_amount),
    status: row.status as OrderStatus,
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at),
    client: normalizedClient as Order["client"],
  };
}

export async function listOrders(filter?: {
  status?: OrderStatus;
  clientId?: string;
}): Promise<Order[]> {
  const adminClient = getSupabaseAdminClient();
  let query = adminClient
    .from("orders")
    .select(ORDER_WITH_CLIENT_SELECT)
    .order("created_at", { ascending: false });

  if (filter?.status) {
    query = query.eq("status", filter.status);
  }
  if (filter?.clientId) {
    query = query.eq("client_id", filter.clientId);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === "PGRST200") {
      let fallbackQuery = adminClient
        .from("orders")
        .select(ORDER_BASE_SELECT)
        .order("created_at", { ascending: false });

      if (filter?.status) {
        fallbackQuery = fallbackQuery.eq("status", filter.status);
      }
      if (filter?.clientId) {
        fallbackQuery = fallbackQuery.eq("client_id", filter.clientId);
      }

      const { data: plainData, error: plainError } = await fallbackQuery;
      if (plainError) {
        throw mapPostgrestError(
          plainError,
          "No se pudo consultar la tabla de pedidos."
        );
      }

      const baseOrders = (plainData ?? []).map((row) =>
        normalizeOrderRow(row as unknown as Record<string, unknown>)
      );
      return hydrateOrderClients(baseOrders);
    }

    throw mapPostgrestError(error, "No se pudo consultar la tabla de pedidos.");
  }

  return (data ?? []).map((row) =>
    normalizeOrderRow(row as unknown as Record<string, unknown>)
  );
}

export async function getOrderById(id: string): Promise<Order | null> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("orders")
    .select(ORDER_WITH_CLIENT_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    if (error.code === "PGRST200") {
      const { data: plainData, error: plainError } = await adminClient
        .from("orders")
        .select(ORDER_BASE_SELECT)
        .eq("id", id)
        .maybeSingle();

      if (plainError) {
        throw mapPostgrestError(plainError, "No se pudo consultar el pedido.");
      }
      if (!plainData) return null;

      const [hydrated] = await hydrateOrderClients([
        normalizeOrderRow(plainData as unknown as Record<string, unknown>),
      ]);
      return hydrated ?? null;
    }

    throw mapPostgrestError(error, "No se pudo consultar el pedido.");
  }

  return data
    ? normalizeOrderRow(data as unknown as Record<string, unknown>)
    : null;
}

export async function createOrderRecord(input: OrderInput): Promise<Order> {
  const existingClient = await getClientById(input.client_id);
  if (!existingClient) {
    throw new SupabaseServiceError(
      "El cliente seleccionado no existe en Supabase.",
      404
    );
  }

  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("orders")
    .insert({
      client_id: input.client_id,
      artwork_mongo_id: input.artwork_mongo_id,
      artwork_title_snapshot: input.artwork_title_snapshot,
      total_amount: input.total_amount,
      status: input.status ?? "pending",
      notes: input.notes ?? "",
    })
    .select(ORDER_BASE_SELECT)
    .single();

  if (error) {
    throw mapPostgrestError(error, "No se pudo crear el pedido.");
  }

  const created = normalizeOrderRow(data as unknown as Record<string, unknown>);
  return {
    ...created,
    client: {
      id: existingClient.id,
      full_name: existingClient.full_name,
      email: existingClient.email,
      phone: existingClient.phone,
    },
  };
}

export async function updateOrderRecord(
  id: string,
  input: Partial<OrderInput>
): Promise<Order | null> {
  if (input.client_id) {
    const existingClient = await getClientById(input.client_id);
    if (!existingClient) {
      throw new SupabaseServiceError(
        "El cliente especificado no existe en Supabase.",
        404
      );
    }
  }

  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("orders")
    .update(input)
    .eq("id", id)
    .select(ORDER_BASE_SELECT)
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "No se pudo actualizar el pedido.");
  }

  if (!data) return null;
  const [hydrated] = await hydrateOrderClients([
    normalizeOrderRow(data as unknown as Record<string, unknown>),
  ]);
  return hydrated ?? null;
}

export async function deleteOrderRecord(id: string): Promise<boolean> {
  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("orders")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapPostgrestError(error, "No se pudo eliminar el pedido.");
  }

  return Boolean(data);
}

export async function hasOtherActiveOrdersForArtwork(
  artworkMongoId: string,
  excludeOrderId?: string
): Promise<boolean> {
  const adminClient = getSupabaseAdminClient();
  let query = adminClient
    .from("orders")
    .select("id")
    .eq("artwork_mongo_id", artworkMongoId.trim())
    .neq("status", "cancelled")
    .limit(1);

  if (excludeOrderId) {
    query = query.neq("id", excludeOrderId);
  }

  const { data, error } = await query;
  if (error) {
    throw mapPostgrestError(
      error,
      "No se pudo verificar si existen otros pedidos activos para la obra."
    );
  }

  return (data ?? []).length > 0;
}

export async function findOrCreateClientByEmail(
  input: ClientInput
): Promise<Client> {
  const adminClient = getSupabaseAdminClient();
  const normalizedEmail = input.email.trim().toLowerCase();

  const { data: existing, error: lookupError } = await adminClient
    .from("clients")
    .select(CLIENT_BASE_SELECT)
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (lookupError) {
    throw mapPostgrestError(lookupError, "No se pudo verificar el cliente.");
  }

  if (existing) {
    return existing as Client;
  }

  return createClientRecord({
    ...input,
    email: normalizedEmail,
  });
}

export async function countActiveOrdersForClient(
  clientId: string
): Promise<number> {
  const adminClient = getSupabaseAdminClient();
  const { count, error } = await adminClient
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .in("status", ["pending", "paid"]);

  if (error) {
    throw mapPostgrestError(
      error,
      "No se pudo verificar el límite de pedidos activos del cliente."
    );
  }

  return count ?? 0;
}
