import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function PUT(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const updated = await serverDb.updateCoupon(Number(id), body);
    if (!updated) return NextResponse.json({ detail: "Coupon not found" }, { status: 404 });
    return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const updated = await serverDb.updateCoupon(Number(id), { is_active: false });
    if (!updated) return NextResponse.json({ detail: "Coupon not found" }, { status: 404 });
    return NextResponse.json({ message: "Coupon deactivated", coupon: updated });
}
