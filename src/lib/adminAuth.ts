import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "artvault_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

function getAdminAuthConfig() {
  const user = process.env.ADMIN_USER?.trim() || "";
  const pass = process.env.ADMIN_PASS?.trim() || "";
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() || "";
  return { user, pass, secret };
}

export function isAdminAuthConfigured(): boolean {
  const { user, pass, secret } = getAdminAuthConfig();
  return user.length > 0 && pass.length > 0 && secret.length > 0;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function verifyAdminCredentials(
  username: string,
  password: string
): boolean {
  const { user, pass } = getAdminAuthConfig();
  if (!user || !pass) return false;
  return safeEqual(username.trim(), user) && safeEqual(password, pass);
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createAdminSessionToken(username: string): string {
  const { secret } = getAdminAuthConfig();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET no está configurado.");
  }

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = JSON.stringify({ u: username, exp });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const signature = signPayload(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null
): { valid: true; username: string } | { valid: false } {
  if (!token) return { valid: false };
  const { secret, user } = getAdminAuthConfig();
  if (!secret || !user) return { valid: false };

  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false };

  const [payloadB64, signature] = parts;
  if (!payloadB64 || !signature) return { valid: false };

  const expectedSignature = signPayload(payloadB64, secret);
  if (!safeEqual(signature, expectedSignature)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { u?: string; exp?: number };

    if (
      typeof parsed.u !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return { valid: false };
    }

    return { valid: true, username: parsed.u };
  } catch {
    return { valid: false };
  }
}

export async function getAdminSession(): Promise<{
  authenticated: boolean;
  username: string | null;
  configured: boolean;
}> {
  const configured = isAdminAuthConfigured();
  if (!configured) {
    return { authenticated: false, username: null, configured: false };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const verified = verifyAdminSessionToken(token);

  if (!verified.valid) {
    return { authenticated: false, username: null, configured: true };
  }

  return { authenticated: true, username: verified.username, configured: true };
}

/**
 * Protege rutas de escritura (POST, PATCH, DELETE) devolviendo 401 si no hay
 * una sesión de administrador válida.
 */
export async function requireAdminSession(): Promise<NextResponse | null> {
  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "La autenticación de administrador no está configurada en el servidor (ADMIN_USER, ADMIN_PASS, ADMIN_SESSION_SECRET).",
      },
      { status: 401 }
    );
  }

  const session = await getAdminSession();
  if (!session.authenticated) {
    return NextResponse.json(
      {
        error:
          "No autorizado. Inicia sesión en /admin para realizar esta operación.",
      },
      { status: 401 }
    );
  }

  return null;
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
