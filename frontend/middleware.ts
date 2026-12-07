import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET_STRING =
    process.env.SECRET_KEY ||
    process.env.NEXTAUTH_SECRET ||
    "77195425c31ee934beb41847fea72610c5c6f94ff173cc896ae81871e7115837";
const SECRET_KEY = new TextEncoder().encode(SECRET_STRING);

// ── Sliding-Window Rate Limiter (Per-IP, Edge-Safe) ──
interface RateEntry {
    count: number;
    resetAt: number;
}
const rateMap = new Map<string, RateEntry>();

function checkRateLimit(key: string, limit: number, windowMs = 60_000): { allowed: boolean; retryAfter: number } {
    const now = Date.now();
    // Periodic cleanup to prevent unbounded memory growth
    if (rateMap.size > 5000) {
        for (const [k, v] of rateMap.entries()) {
            if (now > v.resetAt) rateMap.delete(k);
        }
    }

    const entry = rateMap.get(key);
    if (!entry || now > entry.resetAt) {
        rateMap.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfter: 0 };
    }
    entry.count += 1;
    if (entry.count > limit) {
        return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
    }
    return { allowed: true, retryAfter: 0 };
}

function getClientIp(req: NextRequest): string {
    return (
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        req.headers.get("x-real-ip") ||
        "unknown"
    );
}

// ── Route Classification: Protected Staff/Admin Endpoints ──
function requiresStaffAuth(pathname: string, method: string): boolean {
    const m = method.toUpperCase();

    // Public auth & health
    if (pathname === "/api/health" || pathname === "/api/sync/status" || pathname === "/api/realtime") {
        return false;
    }
    if (pathname === "/api/auth/login" || pathname === "/api/auth/refresh") {
        return false;
    }

    // Protected auth endpoints
    if (pathname.startsWith("/api/auth/")) return true;

    // Orders: POST /api/orders (create) & GET /api/orders/[id] & POST /api/orders/[id]/cancel are customer-accessible;
    // GET /api/orders (list all) & kitchen/POS mutations require staff JWT.
    if (pathname === "/api/orders" && m === "GET") return true;
    if (/^\/api\/orders\/\d+\/(status|append-items|transfer-table|void|change-payment-method)$/.test(pathname)) {
        return true;
    }
    if (/^\/api\/orders\/\d+$/.test(pathname) && m === "PATCH") return true;

    // Tables: GET & /call (customer waiter buzzer) are public; status & settle require staff JWT
    if (/^\/api\/tables\/\d+\/(status|settle-and-free)$/.test(pathname)) return true;

    // Service calls: POST is public (customer buzzer), GET & attend require staff JWT
    if (pathname === "/api/service-calls" && m === "GET") return true;
    if (/^\/api\/(tables\/)?service-calls\/\d+\/attend$/.test(pathname)) return true;

    // Menu & Categories: GET is public; mutations require staff JWT
    if ((pathname.startsWith("/api/menu") || pathname.startsWith("/api/categories")) && m !== "GET") {
        return true;
    }

    // Outlets: GET is public; PUT requires staff/owner JWT
    if (pathname.startsWith("/api/outlets") && m !== "GET") return true;

    // Payments: dynamic-upi, submit-upi-ref, create/verify razorpay are customer-accessible;
    // list all, verify-upi, cash-tender, mark-cash-paid, record-payment, split-payment require staff JWT
    if (pathname === "/api/payments" && m === "GET") return true;
    if (
        pathname === "/api/payments/verify-upi" ||
        pathname === "/api/payments/cash-tender" ||
        /^\/api\/payments\/\d+\/(verify-upi|mark-cash-paid|record-payment|split-payment)$/.test(pathname)
    ) {
        return true;
    }

    // Shifts, Stock, Analytics, Audit, Sync Trigger
    if (pathname.startsWith("/api/shifts")) return true;
    if (pathname.startsWith("/api/stock")) return true;
    if (pathname.startsWith("/api/analytics")) return true;
    if (pathname.startsWith("/api/audit")) return true;
    if (pathname === "/api/sync/trigger") return true;

    // Reservations: POST (book) and /lookup/[query] are public; GET all & status update require staff JWT
    if (pathname === "/api/reservations" && m === "GET") return true;
    if (/^\/api\/reservations\/\d+\/status$/.test(pathname)) return true;

    // Coupons: /active & /validate are public; admin CRUD requires staff/owner JWT
    if (pathname === "/api/coupons" || /^\/api\/coupons\/\d+/.test(pathname)) {
        return true;
    }

    // Customer Admin CRM
    if (pathname.startsWith("/api/customer/admin")) return true;

    return false;
}

function requiresOwnerRole(pathname: string, method: string): boolean {
    const m = method.toUpperCase();
    if (pathname.startsWith("/api/audit")) return true;
    if (pathname === "/api/auth/switch-branch") return true;
    if (pathname.startsWith("/api/outlets") && m !== "GET") return true;
    if ((pathname === "/api/coupons" || /^\/api\/coupons\/\d+/.test(pathname)) && m !== "GET") return true;
    return false;
}

export async function middleware(req: NextRequest) {
    const { pathname } = req.nextUrl;

    if (!pathname.startsWith("/api/")) {
        return NextResponse.next();
    }

    const ip = getClientIp(req);

    // 1. Apply Rate Limits
    if (pathname === "/api/auth/login") {
        const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
        if (!rl.allowed) {
            return NextResponse.json(
                { detail: "Too many login attempts. Please wait a minute and try again." },
                { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
            );
        }
    } else if (pathname === "/api/orders" && req.method === "POST") {
        const rl = checkRateLimit(`order:${ip}`, 25, 60_000);
        if (!rl.allowed) {
            return NextResponse.json(
                { detail: "Too many order requests. Please slow down." },
                { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
            );
        }
    } else {
        const rl = checkRateLimit(`api:${ip}`, 200, 60_000);
        if (!rl.allowed) {
            return NextResponse.json(
                { detail: "Rate limit exceeded. Please retry shortly." },
                { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
            );
        }
    }

    // 2. Verify Staff/Owner JWT for protected endpoints
    if (requiresStaffAuth(pathname, req.method)) {
        const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return NextResponse.json(
                { detail: "Authentication required. Please log in to Admin/Staff portal." },
                { status: 401 }
            );
        }

        const token = authHeader.substring(7).trim();
        try {
            const { payload } = await jwtVerify(token, SECRET_KEY, { algorithms: ["HS256"] });
            const role = String(payload.role || "");

            // Prevent customer tokens from accessing staff/admin endpoints
            if (role !== "owner" && role !== "staff") {
                return NextResponse.json(
                    { detail: "Forbidden: Staff or Owner role required." },
                    { status: 403 }
                );
            }

            if (requiresOwnerRole(pathname, req.method) && role !== "owner") {
                return NextResponse.json(
                    { detail: "Forbidden: Owner privileges required for this action." },
                    { status: 403 }
                );
            }
        } catch {
            return NextResponse.json(
                { detail: "Session expired or invalid token. Please log in again." },
                { status: 401 }
            );
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/api/:path*"],
};
