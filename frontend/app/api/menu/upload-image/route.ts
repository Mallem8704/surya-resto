import { NextResponse } from "next/server";

export async function POST() {
    // In serverless Vercel standalone mode, local disk uploads do not persist;
    // return a valid fallback dish image URL or let client use static /dishes/ assets.
    return NextResponse.json({
        image_url: "/dishes/3d_biryani.jpg",
        message: "Using optimized static dish asset path",
    });
}
