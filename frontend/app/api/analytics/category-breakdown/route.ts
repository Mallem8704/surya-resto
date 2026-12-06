import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const [orders, categories, menuItems] = await Promise.all([
        serverDb.getOrders(),
        serverDb.getCategories(false),
        serverDb.getMenuItems(),
    ]);
    const itemCatMap = new Map(menuItems.map((m) => [m.id, m.category_id]));
    const catNameMap = new Map(categories.map((c) => [c.id, c.name]));

    const breakdown: Record<string, { category: string; count: number; revenue_paise: number }> = {};
    for (const order of orders) {
        if (order.status === "cancelled" || order.status === "void") continue;
        for (const item of order.items) {
            const catId = item.item_id ? itemCatMap.get(item.item_id) : undefined;
            const catName = (catId && catNameMap.get(catId)) || "Other";
            if (!breakdown[catName]) breakdown[catName] = { category: catName, count: 0, revenue_paise: 0 };
            breakdown[catName].count += item.qty;
            breakdown[catName].revenue_paise += item.total_price_paise;
        }
    }
    return NextResponse.json(Object.values(breakdown).sort((a, b) => b.revenue_paise - a.revenue_paise));
}
