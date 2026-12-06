import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
    try {
        const { id } = await context.params;
        const orderId = Number(id);
        if (isNaN(orderId)) {
            return NextResponse.json({ detail: "Invalid order ID" }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const newItems = body.items || [];
        if (!Array.isArray(newItems) || newItems.length === 0) {
            return NextResponse.json({ detail: "No items provided" }, { status: 400 });
        }

        const updated = await serverDb.appendOrderItems(orderId, newItems);
        if (!updated) {
            return NextResponse.json({ detail: "Order not found" }, { status: 404 });
        }

        return NextResponse.json(updated, { status: 200 });
    } catch (err: any) {
        console.error("POST /api/orders/[id]/append-items error:", err);
        return NextResponse.json({ detail: err.message || "Failed to append items" }, { status: 500 });
    }
}
