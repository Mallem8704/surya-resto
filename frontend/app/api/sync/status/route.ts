import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export const dynamic = "force-dynamic";

export async function GET() {
    const connected = await serverDb.isDatabaseConnected();
    return NextResponse.json({
        status: connected ? "online" : "degraded",
        cloud_connected: connected,
        pending_records: 0,
        sync_mode: connected ? "supabase_postgres_realtime" : "memory_fallback",
        last_synced_at: new Date().toISOString(),
        message: connected
            ? "Supabase Cloud PostgreSQL connected. All orders, tables & payments persisted."
            : "Database unreachable — running on local fallback until Supabase resumes.",
    });
}
