import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const coupons = await serverDb.getAllCoupons();
    return NextResponse.json(coupons);
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        if (!body.code) {
            return NextResponse.json({ detail: "Coupon code is required" }, { status: 400 });
        }
        const created = await serverDb.createCoupon(body);
        return NextResponse.json(created, { status: 201 });
    } catch (err: any) {
        return NextResponse.json({ detail: err?.message || "Failed to create coupon" }, { status: 500 });
    }
}
