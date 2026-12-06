import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { getAuthenticatedCustomer } from "@/lib/authServer";

export async function GET(req: NextRequest) {
    const cust = await getAuthenticatedCustomer(req);
    if (!cust?.phone) {
        return NextResponse.json({ detail: "Customer authentication required" }, { status: 401 });
    }
    const res = await serverDb.checkCustomer(cust.phone);
    if (res.exists && res.customer) return NextResponse.json(res.customer);
    const created = await serverDb.quickLoginCustomer(cust.phone, cust.name);
    return NextResponse.json(created);
}
