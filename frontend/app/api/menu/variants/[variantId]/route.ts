import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

interface RouteContext {
    params: Promise<{ variantId: string }>;
}

export async function PUT(req: NextRequest, context: RouteContext) {
    const { variantId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const sb = getSupabaseAdmin();
    if (sb) {
        try {
            const { data } = await sb
                .from("menu_item_variants")
                .update(body)
                .eq("id", Number(variantId))
                .select()
                .single();
            if (data) return NextResponse.json(data);
        } catch {
            // fallback
        }
    }
    return NextResponse.json({ id: Number(variantId), ...body });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    const { variantId } = await context.params;
    await serverDb.deleteMenuVariant(Number(variantId));
    return NextResponse.json({ deleted: true });
}
