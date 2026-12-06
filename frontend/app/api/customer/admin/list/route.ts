import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").toLowerCase().trim();
    const [customers, orders] = await Promise.all([serverDb.listCustomersAdmin(), serverDb.getOrders()]);

    const enriched = customers.map((c: any) => {
        const custOrders = orders.filter(
            (o) => o.customer_phone && c.phone && o.customer_phone.replace(/\D/g, "") === c.phone.replace(/\D/g, "")
        );
        const totalSpentPaise = custOrders
            .filter((o) => o.payment_status === "paid")
            .reduce((sum, o) => sum + o.total_paise, 0);
        return {
            ...c,
            orders_count: custOrders.length,
            total_spent_paise: totalSpentPaise,
            tier: totalSpentPaise >= 500000 ? "VIP" : totalSpentPaise >= 150000 ? "Regular" : "New",
        };
    });

    const filtered = search
        ? enriched.filter(
              (c: any) =>
                  c.name?.toLowerCase().includes(search) ||
                  c.phone?.toLowerCase().includes(search)
          )
        : enriched;

    return NextResponse.json(filtered);
}
