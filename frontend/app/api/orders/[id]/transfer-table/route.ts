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
        const targetTableId = Number(body.target_table_id);
        if (isNaN(targetTableId)) {
            return NextResponse.json({ detail: "Valid target_table_id is required" }, { status: 400 });
        }

        const updated = await serverDb.transferOrderTable(orderId, targetTableId);
        if (!updated) {
            return NextResponse.json({ detail: "Order or target table not found" }, { status: 404 });
        }

        return NextResponse.json(updated, { status: 200 });
    } catch (err: any) {
        console.error("POST /api/orders/[id]/transfer-table error:", err);
        return NextResponse.json({ detail: err.message || "Failed to transfer table" }, { status: 500 });
    }
}
