"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock, LogOut, ShieldCheck } from "lucide-react";
import { AdminHealthPanel } from "@/components/AdminHealthPanel";
import { AdminWorkspace } from "@/components/AdminWorkspace";

interface SessionState {
  loading: boolean;
  authenticated: boolean;
  username: string | null;
  configured: boolean;
}

export function AdminAuthGate() {
  const [session, setSession] = useState<SessionState>({
    loading: true,
    authenticated: false,
    username: null,
    configured: true,
  });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    const res = await fetch("/api/admin/session", { cache: "no-store" });
    const data = await res.json();
    return {
      authenticated: Boolean(data?.authenticated),
      username: (data?.username as string | null) ?? null,
      configured: Boolean(data?.configured ?? true),
    };
  }, []);

  useEffect(() => {
    let active = true;
    checkSession()
      .then((result) => {
        if (!active) return;
        setSession({
          loading: false,
          authenticated: result.authenticated,
          username: result.username,
          configured: result.configured,
        });
      })
      .catch(() => {
        if (!active) return;
        setSession({
          loading: false,
          authenticated: false,
          username: null,
          configured: true,
        });
      });

    return () => {
      active = false;
    };
  }, [checkSession]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "No se pudo iniciar sesión.");
      }

      setPassword("");
      setSession({
        loading: false,
        authenticated: true,
        username: data.username ?? username.trim(),
        configured: true,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error al iniciar sesión."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setSession((prev) => ({
      ...prev,
      authenticated: false,
      username: null,
    }));
  };

  if (session.loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
        <div className="h-64 animate-pulse rounded-2xl border border-[#E5E0D8] bg-white" />
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <section className="mx-auto max-w-md rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#171614] text-[#FAF8F5]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#171614]">
              Acceso Administrativo
            </h2>
            <p className="text-xs text-[#6E6A63]">
              Inicia sesión para gestionar obras, notas, clientes y pedidos.
            </p>
          </div>
        </div>

        {!session.configured && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            Faltan las variables{" "}
            <code className="font-mono font-semibold">ADMIN_USER</code>,{" "}
            <code className="font-mono font-semibold">ADMIN_PASS</code> y{" "}
            <code className="font-mono font-semibold">ADMIN_SESSION_SECRET</code>{" "}
            en el servidor.
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-username"
              className="block text-xs font-medium text-[#44403C]"
            >
              Usuario
            </label>
            <input
              id="admin-username"
              name="username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#8C5828] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-medium text-[#44403C]"
            >
              Contraseña
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#8C5828] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !session.configured}
            className="w-full rounded-full bg-[#171614] py-2.5 text-sm font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Verificando..." : "Iniciar sesión"}
          </button>
        </form>
      </section>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E0D8] bg-white px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2 text-[#44403C]">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          <span>
            Sesión activa como{" "}
            <strong className="font-semibold text-[#171614]">
              {session.username}
            </strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DED8CD] px-3.5 py-1.5 text-xs font-medium text-[#171614] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      <AdminHealthPanel />
      <AdminWorkspace />
    </>
  );
}
