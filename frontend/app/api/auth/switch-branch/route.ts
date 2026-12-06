import { NextRequest, NextResponse } from "next/server";
import { authenticateStaff, signStaffToken } from "@/lib/authServer";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const user = authenticateStaff(body.admin_email || "owner", body.admin_password || "");
    if (!user) {
        return NextResponse.json({ detail: "Invalid administrator password" }, { status: 401 });
    }
    const updatedUser = { ...user, outlet_id: Number(body.target_outlet_id) || 1 };
    const token = await signStaffToken(updatedUser);
    return NextResponse.json({ access_token: token, token_type: "bearer", user: updatedUser });
}
