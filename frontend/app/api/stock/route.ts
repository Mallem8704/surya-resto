import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const items = await serverDb.getStockItems();
    return NextResponse.json(items);
}
