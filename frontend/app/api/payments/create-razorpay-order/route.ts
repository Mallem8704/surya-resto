import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const orderId = Number(body.order_id);
    const order = orderId ? await serverDb.getOrderById(orderId) : null;
    const amountPaise = body.amount_paise || order?.total_paise || 0;
    return NextResponse.json({
        id: `order_rzp_${Date.now()}`,
        amount: amountPaise,
        currency: "INR",
        receipt: order?.order_number || `RCPT-${Date.now()}`,
        key_id: process.env.RAZORPAY_KEY_ID || "rzp_test_suryaKey123",
    });
}
