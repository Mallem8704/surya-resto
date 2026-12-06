import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    if (!body.name || body.price_paise === undefined) {
        return NextResponse.json({ detail: "name and price_paise are required" }, { status: 400 });
    }
    const created = await serverDb.addMenuVariant(Number(id), {
        name: body.name,
        name_te: body.name_te,
        price_paise: Number(body.price_paise),
        is_default: Boolean(body.is_default),
    });
    if (!created) return NextResponse.json({ detail: "Menu item not found" }, { status: 404 });
    return NextResponse.json(created, { status: 201 });
}
