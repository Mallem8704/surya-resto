import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { getAuthenticatedCustomer } from "@/lib/authServer";

export async function GET(req: NextRequest) {
    const cust = await getAuthenticatedCustomer(req);
    if (!cust?.phone) return NextResponse.json([]);
    const addresses = await serverDb.getCustomerAddresses(cust.phone);
    return NextResponse.json(addresses);
}

export async function POST(req: NextRequest) {
    const cust = await getAuthenticatedCustomer(req);
    const body = await req.json().catch(() => ({}));
    const phone = cust?.phone || body.phone;
    if (!phone || !body.address_line) {
        return NextResponse.json({ detail: "Customer phone and address_line are required" }, { status: 400 });
    }
    const created = await serverDb.addCustomerAddress(phone, body);
    return NextResponse.json(created, { status: 201 });
}
