import { NextRequest, NextResponse } from "next/server";
import { serverDb } from "@/lib/serverDb";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

interface RouteContext {
    params: Promise<{ addonId: string }>;
}

export async function PUT(req: NextRequest, context: RouteContext) {
    const { addonId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const sb = getSupabaseAdmin();
    if (sb) {
        try {
            const { data } = await sb
                .from("menu_item_addons")
                .update(body)
                .eq("id", Number(addonId))
                .select()
                .single();
            if (data) return NextResponse.json(data);
        } catch {
            // fallback
        }
    }
    return NextResponse.json({ id: Number(addonId), ...body });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    const { addonId } = await context.params;
    await serverDb.deleteMenuAddon(Number(addonId));
    return NextResponse.json({ deleted: true });
}
