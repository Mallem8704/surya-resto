import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const changeQty = Number(body.change_qty ?? 0);
    const reason = body.reason || "manual_adjustment";
    const res = await serverDb.adjustStock(Number(id), changeQty, reason, body.notes);
    if (!res) return NextResponse.json({ detail: "Menu item not found" }, { status: 404 });
    return NextResponse.json(res);
}
