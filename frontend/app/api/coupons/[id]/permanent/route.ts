import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    const { id } = await context.params;
    await serverDb.deleteCoupon(Number(id));
    return NextResponse.json({ message: "Coupon permanently deleted" });
}
