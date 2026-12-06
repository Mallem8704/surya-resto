import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const orderId = searchParams.get("order_id");
        const payments = await serverDb.getPayments(orderId ? Number(orderId) : undefined);
        return NextResponse.json(payments, { status: 200 });
    } catch (err: any) {
        console.error("GET /api/payments error:", err);
        return NextResponse.json({ detail: err.message || "Failed to fetch payments" }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));
        const { order_id, amount_paise, method } = body;

        if (!order_id) {
            return NextResponse.json({ detail: "order_id is required" }, { status: 400 });
        }

        const [order, outlet] = await Promise.all([
            await serverDb.getOrderById(Number(order_id)),
            await serverDb.getOutlet(),
        ]);

        if (!order) {
            return NextResponse.json({ detail: "Order not found" }, { status: 404 });
        }

        const payablePaise = amount_paise || order.total_paise;
        const amountRupees = (payablePaise / 100).toFixed(2);
        const note = `Bill_${order.order_number}`;
        const upiString = `upi://pay?pa=${encodeURIComponent(outlet.upi_vpa)}&pn=${encodeURIComponent(
            outlet.name
        )}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent(note)}`;

        return NextResponse.json(
            {
                order_id: order.id,
                order_number: order.order_number,
                amount_paise: payablePaise,
                amount_rupees: Number(amountRupees),
                upi_vpa: outlet.upi_vpa,
                payee_name: outlet.name,
                upi_string: upiString,
                method: method || "upi",
                status: order.payment_status,
            },
            { status: 200 }
        );
    } catch (err: any) {
        console.error("POST /api/payments error:", err);
        return NextResponse.json({ detail: err.message || "Failed to process payment" }, { status: 500 });
    }
}
