import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const [outlet, summary] = await Promise.all([serverDb.getOutlet(), serverDb.getAnalyticsSummary()]);
    return NextResponse.json([
        {
            outlet_id: outlet.id,
            outlet_name: outlet.name,
            revenue_paise: summary.today_revenue_paise,
            orders_count: summary.today_orders_count,
            average_order_value_paise: summary.average_order_value_paise,
        },
    ]);
}
