import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const orderId = Number(body.order_id);
    if (!orderId) {
        return NextResponse.json({ detail: "order_id is required" }, { status: 400 });
    }
    const res = await serverDb.recordPayment(orderId, "card", body.amount_paise, body.razorpay_payment_id, "Verified Razorpay Payment");
    if (!res) return NextResponse.json({ detail: "Order not found" }, { status: 404 });
    return NextResponse.json({ verified: true, order: res.order, payment: res.payment });
}
