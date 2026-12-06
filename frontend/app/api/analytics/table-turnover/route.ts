import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const [tables, orders] = await Promise.all([serverDb.getTables(), serverDb.getOrders()]);
    const counts = new Map<number, { orders: number; revenue_paise: number }>();
    for (const o of orders) {
        if (o.table_id && o.status !== "cancelled" && o.status !== "void") {
            const cur = counts.get(o.table_id) || { orders: 0, revenue_paise: 0 };
            cur.orders += 1;
            if (o.payment_status === "paid") cur.revenue_paise += o.total_paise;
            counts.set(o.table_id, cur);
        }
    }
    return NextResponse.json(
        tables.map((t) => ({
            table_id: t.id,
            table_label: t.label,
            status: t.status,
            orders_count: counts.get(t.id)?.orders || 0,
            revenue_paise: counts.get(t.id)?.revenue_paise || 0,
        }))
    );
}
