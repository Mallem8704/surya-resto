import { NextRequest } from "next/server";
import { subscribeRealtime, RealtimeMessage, serverDb } from "@/lib/serverDb";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
    const encoder = new TextEncoder();

    let unsubscribe: (() => void) | null = null;
    let keepAliveInterval: NodeJS.Timeout | null = null;
    let dbPollInterval: NodeJS.Timeout | null = null;

    const stream = new ReadableStream({
        start(controller) {
            const sendEvent = (msg: RealtimeMessage) => {
                try {
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify(msg)}\n\n`));
                } catch {
                    // Controller closed
                }
            };

            sendEvent({
                type: "CONNECTED",
                payload: { client_time: new Date().toISOString() },
                timestamp: new Date().toISOString(),
            });

            // 1. Local process broadcasts (instant when same instance)
            unsubscribe = subscribeRealtime((msg: RealtimeMessage) => {
                sendEvent(msg);
            });

            // 2. Cross-instance Supabase delta polling (every 2.5s) so events from OTHER serverless lambdas arrive in real time!
            let lastCheckIso = new Date().toISOString();
            const seenOrderUpdates = new Map<number, string>();

            dbPollInterval = setInterval(async () => {
                const sb = getSupabaseAdmin();
                if (!sb) return;
                try {
                    const { data: recentOrders } = await sb
                        .from("orders")
                        .select("*, order_items(*), payments(*)")
                        .gte("updated_at", lastCheckIso)
                        .order("updated_at", { ascending: true })
                        .limit(20);

                    if (recentOrders && recentOrders.length > 0) {
                        for (const o of recentOrders) {
                            const stamp = `${o.status}:${o.payment_status}:${o.updated_at}`;
                            if (seenOrderUpdates.get(o.id) !== stamp) {
                                seenOrderUpdates.set(o.id, stamp);
                                const full = await serverDb.getOrderById(o.id);
                                if (full) {
                                    const isNew = o.created_at === o.updated_at && o.status === "placed";
                                    sendEvent({
                                        type: isNew ? "NEW_ORDER" : "ORDER_STATUS_CHANGED",
                                        payload: full,
                                        timestamp: new Date().toISOString(),
                                    });
                                }
                            }
                        }
                        lastCheckIso = recentOrders[recentOrders.length - 1].updated_at || new Date().toISOString();
                    }

                    const { data: pendingCalls } = await sb
                        .from("service_calls")
                        .select("*")
                        .eq("status", "pending")
                        .gte("created_at", lastCheckIso)
                        .limit(10);

                    if (pendingCalls && pendingCalls.length > 0) {
                        for (const call of pendingCalls) {
                            sendEvent({
                                type: "SERVICE_CALL",
                                payload: call,
                                timestamp: new Date().toISOString(),
                            });
                        }
                    }
                } catch {
                    // Ignore transient poll errors
                }
            }, 2500);

            // 3. Keepalive ping every 20 seconds
            keepAliveInterval = setInterval(() => {
                try {
                    const ping = `data: ${JSON.stringify({ type: "PING", timestamp: new Date().toISOString() })}\n\n`;
                    controller.enqueue(encoder.encode(ping));
                } catch {
                    // Controller closed
                }
            }, 20000);
        },
        cancel() {
            if (unsubscribe) {
                unsubscribe();
                unsubscribe = null;
            }
            if (keepAliveInterval) {
                clearInterval(keepAliveInterval);
                keepAliveInterval = null;
            }
            if (dbPollInterval) {
                clearInterval(dbPollInterval);
                dbPollInterval = null;
            }
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
        },
    });
}
