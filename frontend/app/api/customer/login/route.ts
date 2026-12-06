import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { signCustomerToken } from "@/lib/authServer";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));
        const phone = String(body.phone || "").trim();

        if (!phone || phone.length < 10) {
            return NextResponse.json({ detail: "Valid 10-digit phone number is required" }, { status: 400 });
        }

        const customer = await serverDb.quickLoginCustomer(phone, body.name);

        const token = await signCustomerToken({
            id: customer.id,
            phone: customer.phone,
            name: customer.name || "Customer",
        });

        return NextResponse.json(
            {
                customer,
                access_token: token,
                token_type: "bearer",
            },
            { status: 200 }
        );
    } catch (err: any) {
        console.error("POST /api/customer/login error:", err);
        return NextResponse.json({ detail: err.message || "Login failed" }, { status: 500 });
    }
}
