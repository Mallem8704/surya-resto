import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ customerId: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
    const { customerId } = await context.params;
    const customers = await serverDb.listCustomersAdmin();
    const cust = customers.find((c: any) => c.id === Number(customerId));
    if (!cust) return NextResponse.json({ detail: "Customer not found" }, { status: 404 });
    const orders = await serverDb.getCustomerOrders(cust.phone);
    return NextResponse.json({ customer: cust, orders });
}
