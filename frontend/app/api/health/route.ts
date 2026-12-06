import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export const dynamic = "force-dynamic";

export async function GET() {
    const [outlet, menuItems, tables, dbConnected] = await Promise.all([
        await serverDb.getOutlet(),
        await serverDb.getMenuItems(),
        await serverDb.getTables(),
        await serverDb.isDatabaseConnected(),
    ]);

    return NextResponse.json(
        {
            status: "healthy",
            mode: "standalone-nextjs",
            database: dbConnected ? "supabase-postgres-connected" : "memory-fallback",
            timestamp: new Date().toISOString(),
            restaurant: outlet.name,
            version: "2.1.0",
            total_dishes: menuItems.length,
            total_tables: tables.length,
        },
        { status: 200 }
    );
}
