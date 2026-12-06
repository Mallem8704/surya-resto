import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ query: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
    const { query } = await context.params;
    const results = await serverDb.lookupReservations(decodeURIComponent(query));
    return NextResponse.json(results);
}
