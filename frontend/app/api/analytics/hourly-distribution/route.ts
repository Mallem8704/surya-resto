import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const data = await serverDb.getRevenueOverTime();
    return NextResponse.json(data);
}
