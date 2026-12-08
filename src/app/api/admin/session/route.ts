import { NextResponse, connection } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";

export async function GET() {
  await connection();
  const session = await getAdminSession();
  return NextResponse.json(session, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
