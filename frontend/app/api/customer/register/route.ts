import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { signCustomerToken } from "@/lib/authServer";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    if (!body.phone) {
        return NextResponse.json({ detail: "Phone number is required" }, { status: 400 });
    }
    const customer = await serverDb.quickLoginCustomer(body.phone, body.name);
    const token = await signCustomerToken({
        id: customer.id,
        phone: customer.phone,
        name: customer.name || "Customer",
    });
    return NextResponse.json({ access_token: token, token_type: "bearer", customer }, { status: 201 });
}
