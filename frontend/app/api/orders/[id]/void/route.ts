import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const updated = await serverDb.voidOrder(Number(id), body.reason);
    if (!updated) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json(updated);
}
