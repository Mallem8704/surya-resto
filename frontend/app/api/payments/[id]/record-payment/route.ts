import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const method = body.method || "cash";
    const res = await serverDb.recordPayment(Number(id), method, body.amount_paise, body.txn_id, body.notes);
    if (!res) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json(res);
}
