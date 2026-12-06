import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const method = body.payment_method || body.method;
    if (!method) return NextResponse.json({ detail: "payment_method is required" }, { status: 400 });
    const updated = await serverDb.changePaymentMethod(Number(id), method);
    if (!updated) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json(updated);
}
