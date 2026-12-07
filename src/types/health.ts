export type ServiceConnectionStatus = "connected" | "unconfigured" | "error";

export interface EnvVarStatus {
  key: string;
  configured: boolean;
  scope: "server" | "public";
}

export interface MongoHealthDetail {
  service: "mongodb";
  label: string;
  status: ServiceConnectionStatus;
  latencyMs: number | null;
  databaseName: string | null;
  cacheActive: boolean;
  message: string;
  envVars: EnvVarStatus[];
  checkedAt: string;
}

export interface SupabaseHealthDetail {
  service: "supabase";
  label: string;
  status: ServiceConnectionStatus;
  latencyMs: number | null;
  projectHost: string | null;
  adminClientReady: boolean;
  message: string;
  envVars: EnvVarStatus[];
  checkedAt: string;
}

export interface SystemHealthReport {
  overallStatus: "healthy" | "degraded" | "unconfigured";
  environment: string;
  runtime: "nodejs";
  vercelRegion: string | null;
  checkedAt: string;
  services: {
    mongodb: MongoHealthDetail;
    supabase: SupabaseHealthDetail;
  };
}
