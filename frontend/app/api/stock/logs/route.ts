import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const logs = await serverDb.getStockLogs();
    return NextResponse.json(logs);
}
