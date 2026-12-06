import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const [summary, paymentMethods, topItems, currentShift] = await Promise.all([
        serverDb.getAnalyticsSummary(),
        serverDb.getPaymentMethodsBreakdown(),
        serverDb.getTopItems(10),
        serverDb.getCurrentShift(),
    ]);
    return NextResponse.json({
        generated_at: new Date().toISOString(),
        summary,
        payment_methods: paymentMethods,
        top_items: topItems,
        current_shift: currentShift,
    });
}
