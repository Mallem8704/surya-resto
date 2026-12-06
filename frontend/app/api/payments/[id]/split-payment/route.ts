import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const splits = Array.isArray(body.splits) ? body.splits : [];
    if (splits.length === 0) return NextResponse.json({ detail: "splits array is required" }, { status: 400 });
    const updated = await serverDb.splitPayment(Number(id), splits);
    if (!updated) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json(updated);
}
