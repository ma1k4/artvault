"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";
import type {
  EnvVarStatus,
  ServiceConnectionStatus,
  SystemHealthReport,
} from "@/types/health";

function StatusBadge({ status }: { status: ServiceConnectionStatus }) {
  if (status === "connected") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Conectado
      </span>
    );
  }

  if (status === "unconfigured") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        Sin configurar
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-800">
      <XCircle className="h-3.5 w-3.5" />
      Error de conexión
    </span>
  );
}

function EnvChecklist({ items }: { items: EnvVarStatus[] }) {
  return (
    <div className="mt-4 space-y-2 border-t border-[#F0ECE4] pt-4">
      <p className="text-[11px] font-medium uppercase tracking-wider text-[#78716C]">
        Variables de entorno requeridas
      </p>
      <ul className="space-y-1.5">
        {items.map((env) => (
          <li
            key={env.key}
            className="flex items-center justify-between rounded-lg bg-[#FAF8F5] px-3 py-1.5 text-xs"
          >
            <code className="font-mono text-[#171614]">{env.key}</code>
            <span
              className={`font-medium ${
                env.configured ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {env.configured ? "Configurada" : "Faltante"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminHealthPanel() {
  const [report, setReport] = useState<SystemHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchHealthReport = useCallback(async () => {
    const response = await fetch("/api/health", {
      method: "GET",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al consultar /api/health`);
    }

    return (await response.json()) as SystemHealthReport;
  }, []);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setFetchError(null);

    try {
      const data = await fetchHealthReport();
      setReport(data);
    } catch (error) {
      setFetchError(
        error instanceof Error
          ? error.message
          : "No se pudo consultar el endpoint /api/health."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchHealthReport]);

  useEffect(() => {
    let active = true;

    fetchHealthReport()
      .then((data) => {
        if (!active) return;
        setReport(data);
        setFetchError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFetchError(
          error instanceof Error
            ? error.message
            : "No se pudo consultar el endpoint /api/health."
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchHealthReport]);

  const overallBanner = (() => {
    if (!report) return null;
    if (report.overallStatus === "healthy") {
      return {
        title: "Todos los servicios externos están operativos",
        classes: "border-emerald-200 bg-emerald-50 text-emerald-900",
      };
    }
    if (report.overallStatus === "unconfigured") {
      return {
        title: "Infraestructura pendiente de configuración en .env.local",
        classes: "border-amber-200 bg-amber-50 text-amber-900",
      };
    }
    return {
      title: "Estado parcial o con errores de conexión detectados",
      classes: "border-red-200 bg-red-50 text-red-900",
    };
  })();

  return (
    <section
      aria-labelledby="health-section-title"
      className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col gap-4 border-b border-[#F0ECE4] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#8C5828]">
            <Server className="h-3.5 w-3.5" />
            <span>Diagnóstico en tiempo real · GET /api/health</span>
          </div>
          <h2
            id="health-section-title"
            className="mt-1 font-display text-3xl font-semibold text-[#171614]"
          >
            Estado de Conexión: MongoDB Atlas & Supabase
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Verifica la conectividad activa, latencia y disponibilidad de
            credenciales para despliegue serverless en Vercel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#171614] px-5 py-2.5 text-sm font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Verificando..." : "Verificar conexiones"}</span>
        </button>
      </div>

      {fetchError && (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {fetchError}
        </div>
      )}

      {overallBanner && (
        <div
          className={`mt-5 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${overallBanner.classes}`}
        >
          <span className="font-medium">{overallBanner.title}</span>
          {report && (
            <span className="font-mono text-xs opacity-80">
              Entorno: {report.environment} ·{" "}
              {new Date(report.checkedAt).toLocaleTimeString("es-MX")}
            </span>
          )}
        </div>
      )}

      {loading && !report ? (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-xl border border-[#E5E0D8] bg-[#FAF8F5]" />
          <div className="h-64 animate-pulse rounded-xl border border-[#E5E0D8] bg-[#FAF8F5]" />
        </div>
      ) : (
        report && (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {/* Tarjeta MongoDB Atlas */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#171614] text-[#FAF8F5]">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#171614]">
                        {report.services.mongodb.label}
                      </h3>
                      <p className="text-xs text-[#6E6A63]">
                        Catálogo de obras y procedencia
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={report.services.mongodb.status} />
                </div>

                <p className="mt-4 rounded-lg border border-[#ECE7DE] bg-white p-3 text-xs leading-relaxed text-[#44403C]">
                  {report.services.mongodb.message}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-white p-2.5 border border-[#ECE7DE]">
                    <dt className="text-[#78716C]">Latencia</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#171614]">
                      {report.services.mongodb.latencyMs !== null
                        ? `${report.services.mongodb.latencyMs} ms`
                        : "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 border border-[#ECE7DE]">
                    <dt className="text-[#78716C]">Base de datos</dt>
                    <dd className="mt-0.5 truncate font-mono font-semibold text-[#171614]">
                      {report.services.mongodb.databaseName || "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 border border-[#ECE7DE]">
                    <dt className="text-[#78716C]">Caché global</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#171614]">
                      {report.services.mongodb.cacheActive ? "Activa" : "En espera"}
                    </dd>
                  </div>
                </dl>
              </div>

              <EnvChecklist items={report.services.mongodb.envVars} />
            </div>

            {/* Tarjeta Supabase */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D8] bg-[#FCFBF9] p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#8C5828] text-white">
                      <HardDrive className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#171614]">
                        {report.services.supabase.label}
                      </h3>
                      <p className="text-xs text-[#6E6A63]">
                        Autenticación, Storage y órdenes
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={report.services.supabase.status} />
                </div>

                <p className="mt-4 rounded-lg border border-[#ECE7DE] bg-white p-3 text-xs leading-relaxed text-[#44403C]">
                  {report.services.supabase.message}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-white p-2.5 border border-[#ECE7DE]">
                    <dt className="text-[#78716C]">Latencia</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#171614]">
                      {report.services.supabase.latencyMs !== null
                        ? `${report.services.supabase.latencyMs} ms`
                        : "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 border border-[#ECE7DE] col-span-2">
                    <dt className="text-[#78716C]">Proyecto Host</dt>
                    <dd className="mt-0.5 truncate font-mono font-semibold text-[#171614]">
                      {report.services.supabase.projectHost || "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <EnvChecklist items={report.services.supabase.envVars} />
            </div>
          </div>
        )
      )}
    </section>
  );
}
