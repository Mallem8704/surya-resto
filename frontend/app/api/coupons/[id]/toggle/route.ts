import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    const all = await serverDb.getAllCoupons();
    const existing = all.find((c: any) => c.id === Number(id));
    if (!existing) return NextResponse.json({ detail: "Coupon not found" }, { status: 404 });
    const updated = await serverDb.updateCoupon(Number(id), { is_active: !existing.is_active });
    return NextResponse.json(updated);
}
