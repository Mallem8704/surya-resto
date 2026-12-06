import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const items = await serverDb.getLowStockItems();
    return NextResponse.json(items);
}
