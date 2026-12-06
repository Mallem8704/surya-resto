import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export const dynamic = "force-dynamic";

export async function POST() {
    const res = await serverDb.forceSyncCatalog();
    return NextResponse.json({
        success: res.synced,
        mode: res.mode,
        menu_count: res.menu_count,
        message: res.synced
            ? `Cloud PostgreSQL synchronized (${res.menu_count} dishes synced).`
            : "Cloud database unreachable. Local state retained.",
        synced_at: new Date().toISOString(),
    });
}
