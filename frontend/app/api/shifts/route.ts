import { NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";

export async function GET() {
    const shifts = await serverDb.getShifts();
    return NextResponse.json(shifts);
}
