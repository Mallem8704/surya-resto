import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

interface RouteContext {
    params: Promise<{ addressId: string }>;
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    const { addressId } = await context.params;
    await serverDb.deleteCustomerAddress(Number(addressId));
    return NextResponse.json({ deleted: true });
}
