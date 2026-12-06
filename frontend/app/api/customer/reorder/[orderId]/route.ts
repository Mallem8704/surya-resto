import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ orderId: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
    const { orderId } = await context.params;
    const order = await serverDb.getOrderById(Number(orderId));
    if (!order) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json({
        order_id: order.id,
        items: order.items.map((it) => ({
            menu_item_id: it.item_id,
            item_id: it.item_id,
            variant_id: it.variant_id,
            qty: it.qty,
            notes: it.notes,
        })),
    });
}
