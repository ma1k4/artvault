import { NextResponse, connection } from "next/server";
import { checkMongoHealth } from "@/services/mongoService";
import { checkSupabaseHealth } from "@/services/supabaseService";
import type { SystemHealthReport } from "@/types/health";

export async function GET() {
  // Garantiza ejecución en tiempo de solicitud con Cache Components activado en Next.js 16.
  await connection();

  const [mongodb, supabase] = await Promise.all([
    checkMongoHealth(),
    checkSupabaseHealth(),
  ]);

  let overallStatus: SystemHealthReport["overallStatus"] = "degraded";
  if (mongodb.status === "connected" && supabase.status === "connected") {
    overallStatus = "healthy";
  } else if (
    mongodb.status === "unconfigured" &&
    supabase.status === "unconfigured"
  ) {
    overallStatus = "unconfigured";
  }

  const report: SystemHealthReport = {
    overallStatus,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    runtime: "nodejs",
    vercelRegion: process.env.VERCEL_REGION || null,
    checkedAt: new Date().toISOString(),
    services: {
      mongodb,
      supabase,
    },
  };

  return NextResponse.json(report, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
