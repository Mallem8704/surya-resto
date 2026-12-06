import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const itemId = Number(body.item_id);
    const changeQty = Number(body.change_qty);
    const reason = body.reason || "manual_adjustment";
    if (!itemId || isNaN(changeQty)) {
        return NextResponse.json({ detail: "item_id and change_qty are required" }, { status: 400 });
    }
    const res = await serverDb.adjustStock(itemId, changeQty, reason, body.notes);
    if (!res) return NextResponse.json({ detail: "Menu item not found" }, { status: 404 });
    return NextResponse.json(res);
}
