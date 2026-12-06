import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    if (body.price_paise === undefined) {
        return NextResponse.json({ detail: "price_paise is required" }, { status: 400 });
    }
    const updated = await serverDb.updateMenuPrice(Number(id), Number(body.price_paise));
    if (!updated) return NextResponse.json({ detail: "Menu item not found" }, { status: 404 });
    return NextResponse.json(updated);
}
