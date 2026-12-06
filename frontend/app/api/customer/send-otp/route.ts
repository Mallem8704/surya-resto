import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    return NextResponse.json({
        success: true,
        message: `OTP sent to ${body.phone || "mobile"} (or use instant passwordless login)`,
    });
}
