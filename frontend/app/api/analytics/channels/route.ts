import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const orders = await serverDb.getOrders();
    const channels: Record<string, { channel: string; orders: number; revenue_paise: number }> = {
        dine_in: { channel: "dine_in", orders: 0, revenue_paise: 0 },
        delivery: { channel: "delivery", orders: 0, revenue_paise: 0 },
        takeaway: { channel: "takeaway", orders: 0, revenue_paise: 0 },
    };
    for (const o of orders) {
        if (o.status === "cancelled" || o.status === "void") continue;
        const ch = o.order_type || "dine_in";
        if (!channels[ch]) channels[ch] = { channel: ch, orders: 0, revenue_paise: 0 };
        channels[ch].orders += 1;
        if (o.payment_status === "paid") channels[ch].revenue_paise += o.total_paise;
    }
    return NextResponse.json(Object.values(channels));
}
