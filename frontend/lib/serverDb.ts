/**
 * Server-Side Data Layer & Persistent Supabase Store for Standalone Next.js App.
 * Persists all Outlets, Categories, Menu, Tables, Orders, Payments, Reservations,
 * Shifts, Stock, Coupons, Customers, Service Calls, and Audit Logs to Supabase PostgreSQL,
 * with automatic in-memory fallback if Supabase is temporarily unreachable.
 */
import { SURYA_CATEGORIES, SURYA_MENU_ITEMS, StaticMenuItem, StaticCategory } from "./suryaMenuData";
import { getSupabaseAdmin, markSupabaseFailure, clearSupabaseFailure } from "./supabaseAdmin";

// ── Realtime Event Emitter for SSE (local process) ──
export interface RealtimeMessage {
    type: string;
    payload: any;
    timestamp: string;
}

type SSEListener = (msg: RealtimeMessage) => void;
const sseListeners = new Set<SSEListener>();

export function subscribeRealtime(listener: SSEListener): () => void {
    sseListeners.add(listener);
    return () => sseListeners.delete(listener);
}

export function broadcastRealtime(type: string, payload: any) {
    const msg: RealtimeMessage = {
        type,
        payload,
        timestamp: new Date().toISOString(),
    };
    for (const listener of sseListeners) {
        try {
            listener(msg);
        } catch (err) {
            console.error("Error in SSE listener:", err);
        }
    }
}

// ── Types ──
export interface OutletData {
    id: number;
    name: string;
    address: string;
    phone: string;
    currency: string;
    tax_rate_percent: number;
    opening_hours: string;
    tagline: string;
    logo_url: string;
    gstin: string;
    fssai_license_number: string;
    upi_vpa: string;
    allow_table_booking: boolean;
    allow_table_ordering: boolean;
    allow_delivery: boolean;
}

export const OUTLET_SURYA: OutletData = {
    id: 1,
    name: "Surya Family Restaurant",
    address: "Dhandubatu Street, Bypass Road, Opp. RTC Bus Stand, Kadiri, Andhra Pradesh 515591",
    phone: "+91 98803 58634",
    currency: "INR",
    tax_rate_percent: 5,
    opening_hours: "11:00 AM – 11:30 PM",
    tagline: "Authentic Andhra & Hyderabadi Delights, Biryanis & Tandoor",
    logo_url: "/dishes/cat_biryani.jpg",
    gstin: "37AAAAA0000A1Z5",
    fssai_license_number: "10123000000000",
    upi_vpa: process.env.UPI_MERCHANT_VPA || "9880358634@upi",
    allow_table_booking: true,
    allow_table_ordering: true,
    allow_delivery: true,
};

export interface TableData {
    id: number;
    outlet_id: number;
    label: string;
    qr_code_url: string;
    status: "free" | "occupied" | "reserved";
    active_order_id?: number | null;
}

const initialTables: TableData[] = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    outlet_id: 1,
    label: `T${i + 1}`,
    qr_code_url: `/order?branch=1&table=T${i + 1}`,
    status: "free",
    active_order_id: null,
}));

export interface OrderItemData {
    id: number;
    order_id: number;
    item_id?: number | null;
    variant_id?: number | null;
    variant_name?: string | null;
    selected_addons_json?: string | null;
    item_name: string;
    qty: number;
    unit_price_paise: number;
    total_price_paise: number;
    notes?: string | null;
}

export interface PaymentData {
    id: number;
    order_id: number;
    method: string;
    txn_id?: string | null;
    amount_paise: number;
    status: "pending" | "completed" | "failed" | "refunded";
    paid_at: string;
    notes?: string | null;
}

export interface OrderData {
    id: number;
    outlet_id: number;
    table_id?: number | null;
    table_label?: string | null;
    idempotency_key?: string | null;
    order_type: "dine_in" | "delivery" | "takeaway";
    customer_name?: string | null;
    customer_phone?: string | null;
    delivery_address?: string | null;
    delivery_status: "pending" | "out_for_delivery" | "delivered";
    delivery_fee_paise: number;
    order_number: string;
    status: "placed" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "served" | "cancelled" | "void";
    subtotal_paise: number;
    tax_paise: number;
    discount_paise: number;
    coupon_code?: string | null;
    total_paise: number;
    payment_status: "pending" | "paid" | "failed";
    payment_method: "upi" | "card" | "cash" | "counter" | "cod";
    customer_notes?: string | null;
    created_at: string;
    updated_at: string;
    items: OrderItemData[];
    payments: PaymentData[];
}

// ── In-Memory Fallback Container ──
interface DBState {
    categories: StaticCategory[];
    menuItems: StaticMenuItem[];
    tables: TableData[];
    orders: OrderData[];
    payments: PaymentData[];
    serviceCalls: any[];
    reservations: any[];
    shifts: any[];
    coupons: any[];
    customers: Map<string, any>;
    addresses: Map<string, any[]>;
    stockLogs: any[];
    auditLogs: any[];
    nextOrderId: number;
    nextPaymentId: number;
    nextReservationId: number;
    nextShiftId: number;
    nextCouponId: number;
    nextAddressId: number;
    nextStockLogId: number;
    nextAuditId: number;
    supabaseSeeded: boolean;
}

const globalForDB = globalThis as unknown as { __SURYA_DB_STATE__?: DBState };

if (!globalForDB.__SURYA_DB_STATE__) {
    globalForDB.__SURYA_DB_STATE__ = {
        categories: [...SURYA_CATEGORIES],
        menuItems: SURYA_MENU_ITEMS.map((m) => ({
            ...m,
            variants: m.variants ? m.variants.map((v) => ({ ...v })) : [],
            addons: m.addons ? m.addons.map((a) => ({ ...a })) : [],
        })),
        tables: [...initialTables],
        orders: [],
        payments: [],
        serviceCalls: [],
        reservations: [],
        shifts: [
            {
                id: 1,
                outlet_id: 1,
                cashier_id: 1,
                cashier_name: "Surya Managing Director",
                shift_name: "Morning Counter Shift",
                status: "open",
                opened_at: new Date().toISOString(),
                opening_float_paise: 200000,
                cash_sales_paise: 0,
                upi_sales_paise: 0,
                card_sales_paise: 0,
                petty_cash_in_paise: 0,
                petty_cash_out_paise: 0,
                expected_cash_paise: 200000,
            },
        ],
        coupons: [
            {
                id: 1,
                outlet_id: 1,
                code: "WELCOME50",
                description: "Flat ₹50 OFF on Kadiri Deliveries",
                discount_type: "flat",
                discount_value: 5000,
                min_order_paise: 30000,
                max_discount_paise: 0,
                usage_limit: 500,
                is_active: true,
                times_used: 12,
            },
            {
                id: 2,
                outlet_id: 1,
                code: "MANDI10",
                description: "10% OFF on Orders above ₹500",
                discount_type: "percent",
                discount_value: 10,
                min_order_paise: 50000,
                max_discount_paise: 10000,
                usage_limit: 500,
                is_active: true,
                times_used: 28,
            },
        ],
        customers: new Map(),
        addresses: new Map(),
        stockLogs: [],
        auditLogs: [],
        nextOrderId: 101,
        nextPaymentId: 201,
        nextReservationId: 301,
        nextShiftId: 2,
        nextCouponId: 3,
        nextAddressId: 1,
        nextStockLogId: 1,
        nextAuditId: 1,
        supabaseSeeded: false,
    };
}

const db = globalForDB.__SURYA_DB_STATE__;

// ── Helper: Ensure Base Catalog & Tables exist in Supabase ──
async function ensureSupabaseSeeded(): Promise<boolean> {
    const sb = getSupabaseAdmin();
    if (!sb) return false;
    if (db.supabaseSeeded) return true;

    try {
        // Check outlet
        const { data: outlets, error: outErr } = await sb.from("outlets").select("id").limit(1);
        if (outErr) throw outErr;

        if (!outlets || outlets.length === 0) {
            await sb.from("outlets").upsert({
                id: 1,
                name: OUTLET_SURYA.name,
                address: OUTLET_SURYA.address,
                phone: OUTLET_SURYA.phone,
                currency: OUTLET_SURYA.currency,
                tax_rate_percent: OUTLET_SURYA.tax_rate_percent,
                opening_hours: OUTLET_SURYA.opening_hours,
                tagline: OUTLET_SURYA.tagline,
                logo_url: OUTLET_SURYA.logo_url,
                gstin: OUTLET_SURYA.gstin,
                fssai_license_number: OUTLET_SURYA.fssai_license_number,
                upi_vpa: OUTLET_SURYA.upi_vpa,
            });
        }

        // Check categories
        const { count: catCount } = await sb.from("categories").select("id", { count: "exact", head: true });
        if (!catCount || catCount < SURYA_CATEGORIES.length) {
            const catRows = SURYA_CATEGORIES.map((c, idx) => ({
                id: c.id,
                outlet_id: 1,
                name: c.name,
                name_te: c.name_te,
                sort_order: c.sort_order ?? idx + 1,
                is_active: c.is_active !== false,
            }));
            await sb.from("categories").upsert(catRows, { onConflict: "id" });
        }

        // Check menu_items
        const { count: menuCount } = await sb.from("menu_items").select("id", { count: "exact", head: true });
        if (!menuCount || menuCount < SURYA_MENU_ITEMS.length) {
            const menuRows = SURYA_MENU_ITEMS.map((m) => ({
                id: m.id,
                outlet_id: 1,
                category_id: m.category_id,
                name: m.name,
                name_te: m.name_te,
                description: m.description,
                price_paise: m.price_paise,
                image_url: m.image_url,
                is_veg: m.is_veg,
                is_available: m.is_available,
                has_variants: m.has_variants,
                track_stock: m.track_stock,
                stock_qty: m.stock_qty,
                low_stock_threshold: m.low_stock_threshold,
                is_special: m.is_special,
            }));
            // Upsert in chunks of 50 to avoid payload limits
            for (let i = 0; i < menuRows.length; i += 50) {
                await sb.from("menu_items").upsert(menuRows.slice(i, i + 50), { onConflict: "id" });
            }

            // Upsert variants
            const variantRows: any[] = [];
            const addonRows: any[] = [];
            for (const m of SURYA_MENU_ITEMS) {
                if (m.variants && m.variants.length > 0) {
                    for (const v of m.variants) {
                        variantRows.push({
                            ...(v.id ? { id: v.id } : {}),
                            item_id: m.id,
                            name: v.name,
                            name_te: v.name_te || null,
                            price_paise: v.price_paise,
                            is_default: v.is_default ?? false,
                            is_available: v.is_available !== false,
                        });
                    }
                }
                if (m.addons && m.addons.length > 0) {
                    for (const a of m.addons) {
                        addonRows.push({
                            ...(a.id ? { id: a.id } : {}),
                            item_id: m.id,
                            name: a.name,
                            name_te: a.name_te || null,
                            price_paise: a.price_paise,
                            is_available: a.is_available !== false,
                        });
                    }
                }
            }
            if (variantRows.length > 0) {
                await sb.from("menu_item_variants").upsert(variantRows, { onConflict: "id" });
            }
            if (addonRows.length > 0) {
                await sb.from("menu_item_addons").upsert(addonRows, { onConflict: "id" });
            }
        }

        // Check tables
        const { count: tblCount } = await sb.from("tables").select("id", { count: "exact", head: true });
        if (!tblCount || tblCount === 0) {
            await sb.from("tables").upsert(initialTables, { onConflict: "id" });
        }

        // Check coupons
        const { count: cpnCount } = await sb.from("coupons").select("id", { count: "exact", head: true });
        if (!cpnCount || cpnCount === 0) {
            await sb.from("coupons").upsert(db.coupons, { onConflict: "id" });
        }

        clearSupabaseFailure();
        db.supabaseSeeded = true;
        return true;
    } catch (err) {
        markSupabaseFailure(err);
        return false;
    }
}

function mapSupabaseOrder(row: any, tableMap?: Map<number, string>): OrderData {
    return {
        id: row.id,
        outlet_id: row.outlet_id || 1,
        table_id: row.table_id ?? null,
        table_label: row.table_label || (row.table_id && tableMap?.get(row.table_id)) || (row.table_id ? `T${row.table_id}` : null),
        idempotency_key: row.idempotency_key ?? null,
        order_type: row.order_type || "dine_in",
        customer_name: row.customer_name ?? null,
        customer_phone: row.customer_phone ?? null,
        delivery_address: row.delivery_address ?? null,
        delivery_status: row.delivery_status || "pending",
        delivery_fee_paise: row.delivery_fee_paise || 0,
        order_number: row.order_number || `ORD-${String(row.id).padStart(4, "0")}`,
        status: row.status || "placed",
        subtotal_paise: row.subtotal_paise || 0,
        tax_paise: row.tax_paise || 0,
        discount_paise: row.discount_paise || 0,
        coupon_code: row.coupon_code ?? null,
        total_paise: row.total_paise || 0,
        payment_status: row.payment_status || "pending",
        payment_method: row.payment_method || "counter",
        customer_notes: row.customer_notes ?? null,
        created_at: row.created_at || new Date().toISOString(),
        updated_at: row.updated_at || row.created_at || new Date().toISOString(),
        items: Array.isArray(row.order_items) ? row.order_items : Array.isArray(row.items) ? row.items : [],
        payments: Array.isArray(row.payments) ? row.payments : [],
    };
}

function calcAddonsTotal(selectedAddonsJson?: string | null): number {
    if (!selectedAddonsJson) return 0;
    try {
        const parsed = JSON.parse(selectedAddonsJson);
        if (Array.isArray(parsed)) {
            return parsed.reduce((sum, a) => sum + (Number(a?.price_paise) || 0), 0);
        }
    } catch {
        // ignore invalid json
    }
    return 0;
}

// ── Database Access Operations ──
export const serverDb = {
    async isDatabaseConnected(): Promise<boolean> {
        const sb = getSupabaseAdmin();
        if (!sb) return false;
        try {
            const { error } = await sb.from("outlets").select("id").limit(1);
            if (error) throw error;
            clearSupabaseFailure();
            return true;
        } catch (err) {
            markSupabaseFailure(err);
            return false;
        }
    },

    async forceSyncCatalog(): Promise<{ synced: boolean; mode: string; menu_count: number }> {
        db.supabaseSeeded = false;
        const ok = await ensureSupabaseSeeded();
        return {
            synced: ok,
            mode: ok ? "supabase_postgres" : "memory_fallback",
            menu_count: SURYA_MENU_ITEMS.length,
        };
    },

    // Outlets
    async getOutlet(): Promise<OutletData> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb.from("outlets").select("*").eq("id", 1).single();
                if (!error && data) {
                    return {
                        ...OUTLET_SURYA,
                        ...data,
                        upi_vpa: data.upi_vpa || OUTLET_SURYA.upi_vpa,
                    };
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return OUTLET_SURYA;
    },

    // Categories
    async getCategories(activeOnly = true): Promise<StaticCategory[]> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                let q = sb.from("categories").select("*").order("sort_order", { ascending: true });
                if (activeOnly) q = q.eq("is_active", true);
                const { data, error } = await q;
                if (!error && data && data.length > 0) {
                    // Enrich with static icons/images if not stored in SQL
                    const staticMap = new Map(SURYA_CATEGORIES.map((c) => [c.id, c]));
                    return data.map((c: any) => ({
                        ...staticMap.get(c.id),
                        ...c,
                        icon: c.icon || staticMap.get(c.id)?.icon || "Utensils",
                        image_url: c.image_url || staticMap.get(c.id)?.image_url || "/dishes/cat_biryani.jpg",
                    }));
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        if (activeOnly) {
            return db.categories.filter((c) => (c as any).is_active !== false);
        }
        return db.categories;
    },

    async getCategoryById(id: number) {
        const cats = await serverDb.getCategories(false);
        return cats.find((c) => c.id === id);
    },

    // Menu Items
    async getMenuItems(params?: { category_id?: number; is_veg?: boolean; search?: string }): Promise<StaticMenuItem[]> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                let q = sb
                    .from("menu_items")
                    .select("*, variants:menu_item_variants(*), addons:menu_item_addons(*)")
                    .order("id", { ascending: true });

                if (params?.category_id) q = q.eq("category_id", Number(params.category_id));
                if (params?.is_veg !== undefined) q = q.eq("is_veg", params.is_veg);

                const { data, error } = await q;
                if (!error && data && data.length > 0) {
                    const staticMap = new Map(SURYA_MENU_ITEMS.map((m) => [m.id, m]));
                    let items: StaticMenuItem[] = data.map((row: any) => {
                        const st = staticMap.get(row.id);
                        return {
                            ...row,
                            is_spicy: row.is_spicy ?? st?.is_spicy ?? false,
                            is_best_seller: row.is_best_seller ?? st?.is_best_seller ?? false,
                            image_url: row.image_url || st?.image_url || "/dishes/3d_biryani.jpg",
                            variants: Array.isArray(row.variants) && row.variants.length > 0 ? row.variants : st?.variants || [],
                            addons: Array.isArray(row.addons) && row.addons.length > 0 ? row.addons : st?.addons || [],
                        };
                    });
                    if (params?.search) {
                        const s = params.search.toLowerCase();
                        items = items.filter(
                            (i) =>
                                i.name.toLowerCase().includes(s) ||
                                (i.name_te && i.name_te.toLowerCase().includes(s)) ||
                                (i.description && i.description.toLowerCase().includes(s))
                        );
                    }
                    return items;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        let items = db.menuItems;
        if (params?.category_id) {
            items = items.filter((i) => i.category_id === Number(params.category_id));
        }
        if (params?.is_veg !== undefined) {
            items = items.filter((i) => i.is_veg === params.is_veg);
        }
        if (params?.search) {
            const q = params.search.toLowerCase();
            items = items.filter(
                (i) =>
                    i.name.toLowerCase().includes(q) ||
                    (i.name_te && i.name_te.toLowerCase().includes(q)) ||
                    (i.description && i.description.toLowerCase().includes(q))
            );
        }
        return items;
    },

    async getMenuItemById(id: number): Promise<StaticMenuItem | undefined> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_items")
                    .select("*, variants:menu_item_variants(*), addons:menu_item_addons(*)")
                    .eq("id", id)
                    .single();
                if (!error && data) {
                    const st = SURYA_MENU_ITEMS.find((m) => m.id === id);
                    return {
                        ...data,
                        is_spicy: data.is_spicy ?? st?.is_spicy ?? false,
                        is_best_seller: data.is_best_seller ?? st?.is_best_seller ?? false,
                        variants: data.variants?.length ? data.variants : st?.variants || [],
                        addons: data.addons?.length ? data.addons : st?.addons || [],
                    };
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.menuItems.find((i) => i.id === id);
    },

    async toggleItemAvailability(id: number, is_available: boolean) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_items")
                    .update({ is_available })
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) {
                    broadcastRealtime("STOCK_CHANGED", { itemId: id, is_available });
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const item = db.menuItems.find((i) => i.id === id);
        if (item) {
            item.is_available = is_available;
            broadcastRealtime("STOCK_CHANGED", { itemId: id, is_available });
        }
        return item;
    },

    async updateMenuPrice(id: number, price_paise: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_items")
                    .update({ price_paise })
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const item = db.menuItems.find((i) => i.id === id);
        if (item) item.price_paise = price_paise;
        return item;
    },

    async updateMenuStock(id: number, stock_qty: number, track_stock?: boolean, low_stock_threshold?: number) {
        const sb = getSupabaseAdmin();
        const patch: any = { stock_qty };
        if (track_stock !== undefined) patch.track_stock = track_stock;
        if (low_stock_threshold !== undefined) patch.low_stock_threshold = low_stock_threshold;

        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_items")
                    .update(patch)
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const item = db.menuItems.find((i) => i.id === id);
        if (item) Object.assign(item, patch);
        return item;
    },

    async addMenuVariant(itemId: number, payload: { name: string; name_te?: string; price_paise: number; is_default?: boolean }) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_item_variants")
                    .insert({
                        item_id: itemId,
                        name: payload.name,
                        name_te: payload.name_te || null,
                        price_paise: payload.price_paise,
                        is_default: Boolean(payload.is_default),
                        is_available: true,
                    })
                    .select()
                    .single();
                if (!error && data) {
                    await sb.from("menu_items").update({ has_variants: true }).eq("id", itemId);
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const item = db.menuItems.find((i) => i.id === itemId);
        if (!item) return null;
        if (!item.variants) item.variants = [];
        const v = { id: Date.now(), ...payload, is_default: Boolean(payload.is_default), is_available: true };
        item.variants.push(v);
        item.has_variants = true;
        return v;
    },

    async deleteMenuVariant(variantId: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { error } = await sb.from("menu_item_variants").delete().eq("id", variantId);
                if (!error) return { deleted: true };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        for (const item of db.menuItems) {
            if (item.variants) {
                item.variants = item.variants.filter((v) => v.id !== variantId);
            }
        }
        return { deleted: true };
    },

    async addMenuAddon(itemId: number, payload: { name: string; name_te?: string; price_paise: number }) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("menu_item_addons")
                    .insert({
                        item_id: itemId,
                        name: payload.name,
                        name_te: payload.name_te || null,
                        price_paise: payload.price_paise,
                        is_available: true,
                    })
                    .select()
                    .single();
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const item = db.menuItems.find((i) => i.id === itemId);
        if (!item) return null;
        if (!item.addons) item.addons = [];
        const a = { id: Date.now(), ...payload, is_available: true };
        item.addons.push(a);
        return a;
    },

    async deleteMenuAddon(addonId: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { error } = await sb.from("menu_item_addons").delete().eq("id", addonId);
                if (!error) return { deleted: true };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        for (const item of db.menuItems) {
            if (item.addons) {
                item.addons = item.addons.filter((a) => a.id !== addonId);
            }
        }
        return { deleted: true };
    },

    // Tables
    async getTables(): Promise<TableData[]> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb.from("tables").select("*").order("id", { ascending: true });
                if (!error && data && data.length > 0) return data as TableData[];
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.tables;
    },

    async getTableById(id: number): Promise<TableData | undefined> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb.from("tables").select("*").eq("id", id).single();
                if (!error && data) return data as TableData;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.tables.find((t) => t.id === id);
    },

    async updateTableStatus(id: number, status: "free" | "occupied" | "reserved", active_order_id?: number | null) {
        const sb = getSupabaseAdmin();
        const patch: any = { status };
        if (active_order_id !== undefined) patch.active_order_id = active_order_id;

        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("tables")
                    .update(patch)
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) {
                    broadcastRealtime("TABLE_STATUS_CHANGED", data);
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const table = db.tables.find((t) => t.id === id);
        if (table) {
            table.status = status;
            if (active_order_id !== undefined) table.active_order_id = active_order_id;
            broadcastRealtime("TABLE_STATUS_CHANGED", table);
        }
        return table;
    },

    // Service Calls
    async getServiceCalls(status?: string) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                let q = sb.from("service_calls").select("*").order("created_at", { ascending: false }).limit(50);
                if (status) q = q.eq("status", status);
                const { data, error } = await q;
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        let calls = [...db.serviceCalls].reverse();
        if (status) calls = calls.filter((c) => c.status === status);
        return calls;
    },

    async createServiceCall(tableId: number, callType: string) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("service_calls")
                    .insert({
                        outlet_id: 1,
                        table_id: tableId,
                        call_type: callType,
                        status: "pending",
                        created_at: new Date().toISOString(),
                    })
                    .select()
                    .single();
                if (!error && data) {
                    broadcastRealtime("SERVICE_CALL", data);
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const call = {
            id: Date.now(),
            outlet_id: 1,
            table_id: tableId,
            call_type: callType,
            status: "pending",
            created_at: new Date().toISOString(),
        };
        db.serviceCalls.push(call);
        broadcastRealtime("SERVICE_CALL", call);
        return call;
    },

    async attendServiceCall(id: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("service_calls")
                    .update({ status: "attended" })
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) {
                    broadcastRealtime("SERVICE_CALL_ATTENDED", data);
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const call = db.serviceCalls.find((c) => c.id === id);
        if (call) {
            call.status = "attended";
            broadcastRealtime("SERVICE_CALL_ATTENDED", call);
        }
        return call;
    },

    // Orders
    async getOrders(filter?: { status?: string; order_type?: string; limit?: number }): Promise<OrderData[]> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const tables = await serverDb.getTables();
                const tableMap = new Map(tables.map((t) => [t.id, t.label]));

                let q = sb
                    .from("orders")
                    .select("*, order_items(*), payments(*)")
                    .order("id", { ascending: false });

                if (filter?.status) q = q.eq("status", filter.status);
                if (filter?.order_type) q = q.eq("order_type", filter.order_type);
                if (filter?.limit) q = q.limit(filter.limit);

                const { data, error } = await q;
                if (!error && data) {
                    return data.map((r: any) => mapSupabaseOrder(r, tableMap));
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        let orders = [...db.orders].reverse();
        if (filter?.status) orders = orders.filter((o) => o.status === filter.status);
        if (filter?.order_type) orders = orders.filter((o) => o.order_type === filter.order_type);
        if (filter?.limit) orders = orders.slice(0, filter.limit);
        return orders;
    },

    async getOrderById(id: number): Promise<OrderData | undefined> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("orders")
                    .select("*, order_items(*), payments(*)")
                    .eq("id", id)
                    .single();
                if (!error && data) {
                    const tables = await serverDb.getTables();
                    const tableMap = new Map(tables.map((t) => [t.id, t.label]));
                    return mapSupabaseOrder(data, tableMap);
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.orders.find((o) => o.id === id);
    },

    async createOrder(input: {
        order_type?: "dine_in" | "delivery" | "takeaway";
        table_id?: number | null;
        customer_name?: string | null;
        customer_phone?: string | null;
        delivery_address?: string | null;
        delivery_fee_paise?: number;
        items: {
            item_id?: number;
            menu_item_id?: number;
            variant_id?: number | null;
            addon_ids?: number[];
            qty?: number;
            quantity?: number;
            notes?: string;
            selected_addons_json?: string;
        }[];
        customer_notes?: string | null;
        payment_method?: "upi" | "card" | "cash" | "counter" | "cod";
        idempotency_key?: string | null;
        coupon_code?: string | null;
        discount_paise?: number;
    }): Promise<OrderData> {
        const sb = getSupabaseAdmin();
        const useSupabase = Boolean(sb && (await ensureSupabaseSeeded()));

        // Idempotency check
        if (input.idempotency_key) {
            if (useSupabase && sb) {
                try {
                    const { data: existing } = await sb
                        .from("orders")
                        .select("*, order_items(*), payments(*)")
                        .eq("idempotency_key", input.idempotency_key)
                        .maybeSingle();
                    if (existing) {
                        return mapSupabaseOrder(existing);
                    }
                } catch (err) {
                    markSupabaseFailure(err);
                }
            }
            const existingMem = db.orders.find((o) => o.idempotency_key === input.idempotency_key);
            if (existingMem) return existingMem;
        }

        // Resolve menu items for accurate server-side pricing
        const allMenu = await serverDb.getMenuItems();
        const menuMap = new Map(allMenu.map((m) => [m.id, m]));

        let subtotalPaise = 0;
        const preparedItems: Omit<OrderItemData, "id" | "order_id">[] = [];

        for (const it of input.items) {
            const itemId = Number(it.item_id ?? it.menu_item_id);
            const qty = Math.max(1, Number(it.qty ?? it.quantity ?? 1));
            const dish = menuMap.get(itemId);
            let unitPrice = dish ? dish.price_paise : 20000;
            let variantName: string | null = null;

            if (it.variant_id && dish?.variants) {
                const v = dish.variants.find((vr) => vr.id === Number(it.variant_id));
                if (v) {
                    unitPrice = v.price_paise;
                    variantName = v.name;
                }
            }

            let addonsJson = it.selected_addons_json || null;
            if (!addonsJson && Array.isArray(it.addon_ids) && it.addon_ids.length > 0 && dish?.addons) {
                const matchedAddons = dish.addons.filter((a) => a.id && it.addon_ids!.includes(a.id));
                if (matchedAddons.length > 0) {
                    addonsJson = JSON.stringify(matchedAddons);
                }
            }

            unitPrice += calcAddonsTotal(addonsJson);
            const itemTotal = unitPrice * qty;
            subtotalPaise += itemTotal;

            preparedItems.push({
                item_id: itemId || null,
                variant_id: it.variant_id ? Number(it.variant_id) : null,
                variant_name: variantName,
                selected_addons_json: addonsJson,
                item_name: dish ? dish.name : `Item #${itemId}`,
                qty,
                unit_price_paise: unitPrice,
                total_price_paise: itemTotal,
                notes: it.notes || null,
            });
        }

        const taxPaise = Math.round(subtotalPaise * 0.05);
        let discountPaise = input.discount_paise ? Math.max(0, Number(input.discount_paise)) : 0;

        if (input.coupon_code) {
            const val = await serverDb.validateCoupon(input.coupon_code, subtotalPaise);
            if (val.valid && val.discount_paise) {
                discountPaise = val.discount_paise;
            }
        }

        const deliveryFee = input.delivery_fee_paise || 0;
        const totalPaise = Math.max(0, subtotalPaise + taxPaise + deliveryFee - discountPaise);
        const now = new Date().toISOString();

        if (useSupabase && sb) {
            try {
                // Ensure customer exists if phone provided
                let customerId: number | null = null;
                if (input.customer_phone) {
                    const cust = await serverDb.quickLoginCustomer(input.customer_phone, input.customer_name || undefined);
                    customerId = cust?.id || null;
                }

                const tempOrderNumber = `ORD-${Date.now().toString().slice(-6)}`;
                const { data: insertedOrder, error: ordErr } = await sb
                    .from("orders")
                    .insert({
                        outlet_id: 1,
                        table_id: input.table_id || null,
                        idempotency_key: input.idempotency_key || null,
                        order_type: input.order_type || (input.table_id ? "dine_in" : "delivery"),
                        customer_name: input.customer_name || "Guest Diner",
                        customer_phone: input.customer_phone || null,
                        delivery_address: input.delivery_address || null,
                        delivery_status: "pending",
                        delivery_fee_paise: deliveryFee,
                        order_number: tempOrderNumber,
                        status: "placed",
                        subtotal_paise: subtotalPaise,
                        tax_paise: taxPaise,
                        discount_paise: discountPaise,
                        coupon_code: input.coupon_code || null,
                        customer_id: customerId,
                        total_paise: totalPaise,
                        payment_status: "pending",
                        payment_method: input.payment_method || "counter",
                        customer_notes: input.customer_notes || null,
                        synced_to_cloud: true,
                        created_at: now,
                        updated_at: now,
                    })
                    .select()
                    .single();

                if (ordErr || !insertedOrder) throw ordErr;

                // Update human-friendly order_number with real auto-increment ID
                const finalOrderNumber = `ORD-${String(insertedOrder.id).padStart(4, "0")}`;
                await sb.from("orders").update({ order_number: finalOrderNumber }).eq("id", insertedOrder.id);

                // Insert order_items
                const itemRows = preparedItems.map((pi) => ({
                    order_id: insertedOrder.id,
                    ...pi,
                }));
                const { data: insertedItems, error: itemErr } = await sb
                    .from("order_items")
                    .insert(itemRows)
                    .select();
                if (itemErr) throw itemErr;

                // Update table status if dine_in
                if (input.table_id) {
                    await serverDb.updateTableStatus(input.table_id, "occupied", insertedOrder.id);
                }

                const tables = await serverDb.getTables();
                const tableMap = new Map(tables.map((t) => [t.id, t.label]));
                const fullOrder = mapSupabaseOrder(
                    {
                        ...insertedOrder,
                        order_number: finalOrderNumber,
                        order_items: insertedItems || itemRows,
                        payments: [],
                    },
                    tableMap
                );

                broadcastRealtime("NEW_ORDER", fullOrder);
                return fullOrder;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        // Memory fallback
        const id = db.nextOrderId++;
        const orderNumber = `ORD-${String(id).padStart(4, "0")}`;
        const table = input.table_id ? db.tables.find((t) => t.id === input.table_id) : null;
        const lineItems: OrderItemData[] = preparedItems.map((pi, idx) => ({
            id: Date.now() + idx,
            order_id: id,
            ...pi,
        }));

        const newOrder: OrderData = {
            id,
            outlet_id: 1,
            table_id: input.table_id || null,
            table_label: table ? table.label : null,
            idempotency_key: input.idempotency_key || null,
            order_type: input.order_type || (input.table_id ? "dine_in" : "delivery"),
            customer_name: input.customer_name || "Guest Diner",
            customer_phone: input.customer_phone || null,
            delivery_address: input.delivery_address || null,
            delivery_status: "pending",
            delivery_fee_paise: deliveryFee,
            order_number: orderNumber,
            status: "placed",
            subtotal_paise: subtotalPaise,
            tax_paise: taxPaise,
            discount_paise: discountPaise,
            coupon_code: input.coupon_code || null,
            total_paise: totalPaise,
            payment_status: "pending",
            payment_method: input.payment_method || "counter",
            customer_notes: input.customer_notes || null,
            created_at: now,
            updated_at: now,
            items: lineItems,
            payments: [],
        };

        db.orders.push(newOrder);
        if (input.table_id) {
            await serverDb.updateTableStatus(input.table_id, "occupied", id);
        }
        broadcastRealtime("NEW_ORDER", newOrder);
        return newOrder;
    },

    async appendOrderItems(
        orderId: number,
        newItems: Array<{ item_id?: number; menu_item_id?: number; variant_id?: number | null; qty?: number; quantity?: number; notes?: string; selected_addons_json?: string }>
    ): Promise<OrderData | null> {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;

        const allMenu = await serverDb.getMenuItems();
        const menuMap = new Map(allMenu.map((m) => [m.id, m]));

        let addedSubtotal = 0;
        const prepared: Omit<OrderItemData, "id" | "order_id">[] = [];

        for (const it of newItems) {
            const itemId = Number(it.item_id ?? it.menu_item_id);
            const qty = Math.max(1, Number(it.qty ?? it.quantity ?? 1));
            const dish = menuMap.get(itemId);
            let unitPrice = dish ? dish.price_paise : 20000;
            let variantName: string | null = null;

            if (it.variant_id && dish?.variants) {
                const v = dish.variants.find((vr) => vr.id === Number(it.variant_id));
                if (v) {
                    unitPrice = v.price_paise;
                    variantName = v.name;
                }
            }
            unitPrice += calcAddonsTotal(it.selected_addons_json);
            const itemTotal = unitPrice * qty;
            addedSubtotal += itemTotal;

            prepared.push({
                item_id: itemId || null,
                variant_id: it.variant_id ? Number(it.variant_id) : null,
                variant_name: variantName,
                selected_addons_json: it.selected_addons_json || null,
                item_name: dish ? dish.name : `Item #${itemId}`,
                qty,
                unit_price_paise: unitPrice,
                total_price_paise: itemTotal,
                notes: it.notes || null,
            });
        }

        const newSubtotal = order.subtotal_paise + addedSubtotal;
        const newTax = Math.round(newSubtotal * 0.05);
        const newTotal = Math.max(0, newSubtotal + newTax + (order.delivery_fee_paise || 0) - (order.discount_paise || 0));
        const now = new Date().toISOString();

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb.from("order_items").insert(prepared.map((p) => ({ order_id: orderId, ...p })));
                await sb
                    .from("orders")
                    .update({
                        subtotal_paise: newSubtotal,
                        tax_paise: newTax,
                        total_paise: newTotal,
                        updated_at: now,
                    })
                    .eq("id", orderId);

                const updated = await serverDb.getOrderById(orderId);
                if (updated) {
                    broadcastRealtime("RUNNING_KOT_ADDED", updated);
                    return updated;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (memOrder) {
            prepared.forEach((p, idx) => {
                memOrder.items.push({ id: Date.now() + idx, order_id: orderId, ...p });
            });
            memOrder.subtotal_paise = newSubtotal;
            memOrder.tax_paise = newTax;
            memOrder.total_paise = newTotal;
            memOrder.updated_at = now;
            broadcastRealtime("RUNNING_KOT_ADDED", memOrder);
            return memOrder;
        }
        return null;
    },

    async updateOrderStatus(
        id: number,
        status: "placed" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "served" | "cancelled" | "void"
    ): Promise<OrderData | undefined> {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("orders")
                    .update({ status, updated_at: now })
                    .eq("id", id)
                    .select("*, order_items(*), payments(*)")
                    .single();
                if (!error && data) {
                    if (status === "served" || status === "delivered" || status === "cancelled" || status === "void") {
                        if (data.table_id) {
                            await serverDb.updateTableStatus(data.table_id, "free", null);
                        }
                    }
                    const order = mapSupabaseOrder(data);
                    broadcastRealtime("ORDER_STATUS_CHANGED", order);
                    return order;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const order = db.orders.find((o) => o.id === id);
        if (order) {
            order.status = status;
            order.updated_at = now;
            if (status === "served" || status === "delivered" || status === "cancelled" || status === "void") {
                if (order.table_id) {
                    await serverDb.updateTableStatus(order.table_id, "free", null);
                }
            }
            broadcastRealtime("ORDER_STATUS_CHANGED", order);
        }
        return order;
    },

    async transferOrderTable(orderId: number, targetTableId: number): Promise<OrderData | null> {
        const order = await serverDb.getOrderById(orderId);
        const targetTable = await serverDb.getTableById(targetTableId);
        if (!order || !targetTable) return null;

        const oldTableId = order.table_id;
        if (oldTableId) {
            await serverDb.updateTableStatus(oldTableId, "free", null);
        }

        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb
                    .from("orders")
                    .update({ table_id: targetTableId, updated_at: now })
                    .eq("id", orderId);
                await serverDb.updateTableStatus(targetTableId, "occupied", orderId);
                const updated = await serverDb.getOrderById(orderId);
                if (updated) {
                    broadcastRealtime("TABLE_TRANSFERRED", {
                        order_id: updated.id,
                        old_table_id: oldTableId,
                        new_table_id: targetTableId,
                        order: updated,
                    });
                    return updated;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (memOrder) {
            memOrder.table_id = targetTableId;
            memOrder.table_label = targetTable.label;
            memOrder.updated_at = now;
            await serverDb.updateTableStatus(targetTableId, "occupied", memOrder.id);
            broadcastRealtime("TABLE_TRANSFERRED", {
                order_id: memOrder.id,
                old_table_id: oldTableId,
                new_table_id: targetTableId,
                order: memOrder,
            });
            return memOrder;
        }
        return null;
    },

    async settleAndFreeTable(tableId: number) {
        const table = await serverDb.getTableById(tableId);
        if (!table) return null;

        if (table.active_order_id) {
            const sb = getSupabaseAdmin();
            if (sb && (await ensureSupabaseSeeded())) {
                try {
                    await sb
                        .from("orders")
                        .update({ status: "served", payment_status: "paid", updated_at: new Date().toISOString() })
                        .eq("id", table.active_order_id);
                } catch (err) {
                    markSupabaseFailure(err);
                }
            }
            const memOrder = db.orders.find((o) => o.id === table.active_order_id);
            if (memOrder) {
                memOrder.status = "served";
                memOrder.payment_status = "paid";
                memOrder.updated_at = new Date().toISOString();
            }
        }

        const updatedTable = await serverDb.updateTableStatus(tableId, "free", null);
        return updatedTable || table;
    },

    async cancelOrder(orderId: number, reason?: string) {
        const updated = await serverDb.updateOrderStatus(orderId, "cancelled");
        if (updated) {
            await serverDb.logAudit("ORDER_CANCELLED", "order", orderId, { reason });
        }
        return updated;
    },

    async voidOrder(orderId: number, reason?: string) {
        const updated = await serverDb.updateOrderStatus(orderId, "void");
        if (updated) {
            await serverDb.logAudit("ORDER_VOIDED", "order", orderId, { reason });
        }
        return updated;
    },

    async changePaymentMethod(orderId: number, method: "upi" | "card" | "cash" | "counter" | "cod") {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("orders")
                    .update({ payment_method: method, updated_at: now })
                    .eq("id", orderId)
                    .select("*, order_items(*), payments(*)")
                    .single();
                if (!error && data) {
                    const order = mapSupabaseOrder(data);
                    broadcastRealtime("ORDER_STATUS_CHANGED", order);
                    return order;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const order = db.orders.find((o) => o.id === orderId);
        if (order) {
            order.payment_method = method;
            order.updated_at = now;
        }
        return order;
    },

    // Payments
    async getPayments(orderId?: number): Promise<PaymentData[]> {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                let q = sb.from("payments").select("*").order("id", { ascending: false });
                if (orderId) q = q.eq("order_id", orderId);
                const { data, error } = await q;
                if (!error && data) return data as PaymentData[];
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const orders = db.orders;
        const all = orders.flatMap((o) => o.payments);
        return orderId ? all.filter((p) => p.order_id === orderId) : all;
    },

    async submitUpiRef(orderId: number, txnId: string): Promise<PaymentData | null> {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;
        const now = new Date().toISOString();

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: payment, error } = await sb
                    .from("payments")
                    .insert({
                        order_id: orderId,
                        method: "upi",
                        txn_id: txnId,
                        amount_paise: order.total_paise,
                        status: "pending",
                        paid_at: now,
                        notes: `Customer submitted UTR: ${txnId}`,
                        synced_to_cloud: true,
                        created_at: now,
                    })
                    .select()
                    .single();
                if (!error && payment) {
                    await sb.from("orders").update({ payment_method: "upi", updated_at: now }).eq("id", orderId);
                    broadcastRealtime("UPI_PAYMENT_PENDING", { order, payment });
                    return payment as PaymentData;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (!memOrder) return null;
        const payment: PaymentData = {
            id: db.nextPaymentId++,
            order_id: orderId,
            method: "upi",
            txn_id: txnId,
            amount_paise: memOrder.total_paise,
            status: "pending",
            paid_at: now,
            notes: `Customer submitted UTR: ${txnId}`,
        };
        memOrder.payments.push(payment);
        memOrder.payment_method = "upi";
        broadcastRealtime("UPI_PAYMENT_PENDING", { order: memOrder, payment });
        return payment;
    },

    async verifyUpiPayment(orderId: number, isApproved: boolean): Promise<OrderData | null> {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;
        const now = new Date().toISOString();
        const newPaymentStatus = isApproved ? "paid" : "failed";
        const newOrderStatus = isApproved && order.status === "placed" ? "accepted" : order.status;

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb
                    .from("orders")
                    .update({ payment_status: newPaymentStatus, status: newOrderStatus, updated_at: now })
                    .eq("id", orderId);
                await sb
                    .from("payments")
                    .update({ status: isApproved ? "completed" : "failed" })
                    .eq("order_id", orderId);

                const updated = await serverDb.getOrderById(orderId);
                if (updated) {
                    broadcastRealtime(isApproved ? "PAYMENT_CONFIRMED" : "PAYMENT_REJECTED", updated);
                    return updated;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (!memOrder) return null;
        memOrder.payment_status = newPaymentStatus;
        memOrder.status = newOrderStatus;
        memOrder.payments.forEach((p) => (p.status = isApproved ? "completed" : "failed"));
        broadcastRealtime(isApproved ? "PAYMENT_CONFIRMED" : "PAYMENT_REJECTED", memOrder);
        return memOrder;
    },

    async tenderCash(orderId: number, tenderedPaise: number) {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;
        const now = new Date().toISOString();
        const changePaise = Math.max(0, tenderedPaise - order.total_paise);
        const notes = `Tendered: ₹${(tenderedPaise / 100).toFixed(2)}, Change: ₹${(changePaise / 100).toFixed(2)}`;

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: payment, error } = await sb
                    .from("payments")
                    .insert({
                        order_id: orderId,
                        method: "cash",
                        amount_paise: order.total_paise,
                        status: "completed",
                        paid_at: now,
                        notes,
                        synced_to_cloud: true,
                        created_at: now,
                    })
                    .select()
                    .single();
                if (error) throw error;

                await sb
                    .from("orders")
                    .update({ payment_status: "paid", payment_method: "cash", updated_at: now })
                    .eq("id", orderId);

                const updatedOrder = await serverDb.getOrderById(orderId);
                if (updatedOrder) {
                    broadcastRealtime("PAYMENT_CONFIRMED", updatedOrder);
                    return { order: updatedOrder, payment, change_paise: changePaise };
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (!memOrder) return null;
        const payment: PaymentData = {
            id: db.nextPaymentId++,
            order_id: orderId,
            method: "cash",
            amount_paise: memOrder.total_paise,
            status: "completed",
            paid_at: now,
            notes,
        };
        memOrder.payments.push(payment);
        memOrder.payment_status = "paid";
        memOrder.payment_method = "cash";
        broadcastRealtime("PAYMENT_CONFIRMED", memOrder);
        return { order: memOrder, payment, change_paise: changePaise };
    },

    async recordPayment(orderId: number, method: string, amountPaise?: number, txnId?: string, notes?: string) {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;
        const now = new Date().toISOString();
        const amt = amountPaise ?? order.total_paise;

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: payment, error } = await sb
                    .from("payments")
                    .insert({
                        order_id: orderId,
                        method,
                        txn_id: txnId || null,
                        amount_paise: amt,
                        status: "completed",
                        paid_at: now,
                        notes: notes || `Recorded ${method.toUpperCase()} payment`,
                        synced_to_cloud: true,
                        created_at: now,
                    })
                    .select()
                    .single();
                if (error) throw error;

                await sb
                    .from("orders")
                    .update({ payment_status: "paid", payment_method: method, updated_at: now })
                    .eq("id", orderId);

                const updated = await serverDb.getOrderById(orderId);
                if (updated) {
                    broadcastRealtime("PAYMENT_CONFIRMED", updated);
                    return { order: updated, payment };
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (!memOrder) return null;
        const payment: PaymentData = {
            id: db.nextPaymentId++,
            order_id: orderId,
            method,
            txn_id: txnId || null,
            amount_paise: amt,
            status: "completed",
            paid_at: now,
            notes: notes || `Recorded ${method.toUpperCase()} payment`,
        };
        memOrder.payments.push(payment);
        memOrder.payment_status = "paid";
        memOrder.payment_method = method as any;
        broadcastRealtime("PAYMENT_CONFIRMED", memOrder);
        return { order: memOrder, payment };
    },

    async splitPayment(orderId: number, splits: Array<{ method: string; amount_paise: number; txn_id?: string }>) {
        const order = await serverDb.getOrderById(orderId);
        if (!order) return null;
        const now = new Date().toISOString();

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const rows = splits.map((s) => ({
                    order_id: orderId,
                    method: s.method,
                    txn_id: s.txn_id || null,
                    amount_paise: s.amount_paise,
                    status: "completed",
                    paid_at: now,
                    notes: `Split payment (${s.method.toUpperCase()})`,
                    synced_to_cloud: true,
                    created_at: now,
                }));
                await sb.from("payments").insert(rows);
                await sb
                    .from("orders")
                    .update({ payment_status: "paid", updated_at: now })
                    .eq("id", orderId);
                const updated = await serverDb.getOrderById(orderId);
                if (updated) {
                    broadcastRealtime("PAYMENT_CONFIRMED", updated);
                    return updated;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const memOrder = db.orders.find((o) => o.id === orderId);
        if (!memOrder) return null;
        for (const s of splits) {
            memOrder.payments.push({
                id: db.nextPaymentId++,
                order_id: orderId,
                method: s.method,
                txn_id: s.txn_id || null,
                amount_paise: s.amount_paise,
                status: "completed",
                paid_at: now,
                notes: `Split payment (${s.method.toUpperCase()})`,
            });
        }
        memOrder.payment_status = "paid";
        broadcastRealtime("PAYMENT_CONFIRMED", memOrder);
        return memOrder;
    },

    // Reservations
    async createReservation(input: {
        customer_name: string;
        customer_phone: string;
        party_size: number;
        reservation_date: string;
        reservation_time: string;
        seating_preference?: string;
        occasion?: string;
        special_requests?: string;
    }) {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const tempNum = `RES-${Date.now().toString().slice(-6)}`;
                const { data, error } = await sb
                    .from("table_reservations")
                    .insert({
                        outlet_id: 1,
                        reservation_number: tempNum,
                        customer_name: input.customer_name,
                        customer_phone: input.customer_phone,
                        party_size: input.party_size,
                        reservation_date: input.reservation_date,
                        reservation_time: input.reservation_time,
                        seating_preference: input.seating_preference || "standard",
                        occasion: input.occasion || null,
                        special_requests: input.special_requests || null,
                        status: "confirmed",
                        created_at: now,
                        updated_at: now,
                    })
                    .select()
                    .single();
                if (!error && data) {
                    const finalNum = `RES-${String(data.id).padStart(4, "0")}`;
                    await sb.from("table_reservations").update({ reservation_number: finalNum }).eq("id", data.id);
                    const res = { ...data, reservation_number: finalNum };
                    broadcastRealtime("NEW_RESERVATION", res);
                    return res;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const id = db.nextReservationId++;
        const res = {
            id,
            outlet_id: 1,
            reservation_number: `RES-${String(id).padStart(4, "0")}`,
            customer_name: input.customer_name,
            customer_phone: input.customer_phone,
            party_size: input.party_size,
            reservation_date: input.reservation_date,
            reservation_time: input.reservation_time,
            seating_preference: input.seating_preference || "standard",
            occasion: input.occasion || null,
            special_requests: input.special_requests || null,
            status: "confirmed",
            created_at: now,
        };
        db.reservations.push(res);
        broadcastRealtime("NEW_RESERVATION", res);
        return res;
    },

    async getReservations(date?: string) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                let q = sb.from("table_reservations").select("*").order("id", { ascending: false });
                if (date) q = q.eq("reservation_date", date);
                const { data, error } = await q;
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        if (date) return db.reservations.filter((r) => r.reservation_date === date);
        return [...db.reservations].reverse();
    },

    async lookupReservations(query: string) {
        const all = await serverDb.getReservations();
        const q = query.toLowerCase().trim();
        return all.filter(
            (r: any) =>
                r.reservation_number?.toLowerCase().includes(q) ||
                r.customer_phone?.includes(q) ||
                r.customer_name?.toLowerCase().includes(q)
        );
    },

    async updateReservationStatus(id: number, status: "confirmed" | "seated" | "cancelled" | "completed") {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("table_reservations")
                    .update({ status, updated_at: now })
                    .eq("id", id)
                    .select()
                    .single();
                if (!error && data) {
                    broadcastRealtime("RESERVATION_STATUS_CHANGED", data);
                    return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const res = db.reservations.find((r) => r.id === id);
        if (res) {
            res.status = status;
            broadcastRealtime("RESERVATION_STATUS_CHANGED", res);
        }
        return res;
    },

    // Shifts
    async getShifts() {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb.from("cashier_shifts").select("*").order("id", { ascending: false });
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return [...db.shifts].reverse();
    },

    async getCurrentShift() {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("cashier_shifts")
                    .select("*")
                    .eq("status", "open")
                    .order("id", { ascending: false })
                    .limit(1)
                    .maybeSingle();
                if (!error) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.shifts.find((s) => s.status === "open") || null;
    },

    async openShift(openingFloatPaise: number, cashierName: string, cashierId = 1) {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("cashier_shifts")
                    .insert({
                        outlet_id: 1,
                        cashier_id: cashierId,
                        cashier_name: cashierName,
                        shift_name: "Counter Billing Shift",
                        status: "open",
                        opened_at: now,
                        opening_float_paise: openingFloatPaise,
                        cash_sales_paise: 0,
                        upi_sales_paise: 0,
                        card_sales_paise: 0,
                        petty_cash_in_paise: 0,
                        petty_cash_out_paise: 0,
                        expected_cash_paise: openingFloatPaise,
                        created_at: now,
                    })
                    .select()
                    .single();
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const shift = {
            id: db.nextShiftId++,
            outlet_id: 1,
            cashier_id: cashierId,
            cashier_name: cashierName,
            shift_name: "Counter Billing Shift",
            status: "open",
            opened_at: now,
            opening_float_paise: openingFloatPaise,
            cash_sales_paise: 0,
            upi_sales_paise: 0,
            card_sales_paise: 0,
            petty_cash_in_paise: 0,
            petty_cash_out_paise: 0,
            expected_cash_paise: openingFloatPaise,
        };
        db.shifts.push(shift);
        return shift;
    },

    async recordPettyCash(shiftId: number, type: "in" | "out", amountPaise: number, reason: string) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: shift } = await sb
                    .from("cashier_shifts")
                    .select("*")
                    .eq("id", shiftId)
                    .eq("status", "open")
                    .single();
                if (shift) {
                    const patch =
                        type === "in"
                            ? {
                                  petty_cash_in_paise: (shift.petty_cash_in_paise || 0) + amountPaise,
                                  expected_cash_paise: (shift.expected_cash_paise || 0) + amountPaise,
                              }
                            : {
                                  petty_cash_out_paise: (shift.petty_cash_out_paise || 0) + amountPaise,
                                  expected_cash_paise: (shift.expected_cash_paise || 0) - amountPaise,
                              };
                    const { data: updated } = await sb
                        .from("cashier_shifts")
                        .update(patch)
                        .eq("id", shiftId)
                        .select()
                        .single();
                    const entry = { id: Date.now(), shift_id: shiftId, type, amount_paise: amountPaise, reason, timestamp: new Date().toISOString() };
                    broadcastRealtime("PETTY_CASH_RECORDED", { shift: updated, entry });
                    return { shift: updated, entry };
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const shift = db.shifts.find((s) => s.id === shiftId && s.status === "open");
        if (!shift) return null;
        if (type === "in") {
            shift.petty_cash_in_paise += amountPaise;
            shift.expected_cash_paise += amountPaise;
        } else {
            shift.petty_cash_out_paise += amountPaise;
            shift.expected_cash_paise -= amountPaise;
        }
        const entry = { id: Date.now(), shift_id: shiftId, type, amount_paise: amountPaise, reason, timestamp: new Date().toISOString() };
        broadcastRealtime("PETTY_CASH_RECORDED", { shift, entry });
        return { shift, entry };
    },

    async closeShift(shiftId: number, actualCashPaise: number, denominationsJson?: string, closingNotes?: string) {
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: shift } = await sb.from("cashier_shifts").select("*").eq("id", shiftId).single();
                if (shift) {
                    const { data: updated } = await sb
                        .from("cashier_shifts")
                        .update({
                            status: "closed",
                            closed_at: now,
                            actual_cash_paise: actualCashPaise,
                            difference_paise: actualCashPaise - (shift.expected_cash_paise || 0),
                            denominations_json: denominationsJson || null,
                            closing_notes: closingNotes || null,
                        })
                        .eq("id", shiftId)
                        .select()
                        .single();
                    return updated;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        const shift = db.shifts.find((s) => s.id === shiftId);
        if (shift) {
            shift.status = "closed";
            shift.closed_at = now;
            shift.actual_cash_paise = actualCashPaise;
            shift.difference_paise = actualCashPaise - shift.expected_cash_paise;
            shift.denominations_json = denominationsJson || null;
            shift.closing_notes = closingNotes || null;
        }
        return shift;
    },

    // Customer CRM
    async checkCustomer(phone: string) {
        const cleanPhone = phone.replace(/\D/g, "");
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("customers").select("*").eq("phone", cleanPhone).maybeSingle();
                if (data) return { exists: true, customer: data };
                return { exists: false };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const cust = db.customers.get(cleanPhone);
        return cust ? { exists: true, customer: cust } : { exists: false };
    },

    async quickLoginCustomer(phone: string, name?: string) {
        const cleanPhone = phone.replace(/\D/g, "");
        const now = new Date().toISOString();
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: existing } = await sb.from("customers").select("*").eq("phone", cleanPhone).maybeSingle();
                if (existing) {
                    if (name && existing.name !== name) {
                        const { data: updated } = await sb
                            .from("customers")
                            .update({ name })
                            .eq("id", existing.id)
                            .select()
                            .single();
                        return updated || existing;
                    }
                    return existing;
                }
                const { data: created, error } = await sb
                    .from("customers")
                    .insert({
                        phone: cleanPhone,
                        name: name || `Customer ${cleanPhone.slice(-4)}`,
                        synced_to_cloud: true,
                        created_at: now,
                    })
                    .select()
                    .single();
                if (!error && created) return created;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }

        let cust = db.customers.get(cleanPhone);
        if (!cust) {
            cust = {
                id: db.customers.size + 1,
                phone: cleanPhone,
                name: name || `Customer ${cleanPhone.slice(-4)}`,
                default_address: null,
                created_at: now,
                orders_count: 0,
            };
            db.customers.set(cleanPhone, cust);
        } else if (name && cust.name !== name) {
            cust.name = name;
        }
        return cust;
    },

    async saveCustomerAddress(phone: string, address: string) {
        const cleanPhone = phone.replace(/\D/g, "");
        const cust = await serverDb.quickLoginCustomer(cleanPhone);
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded()) && cust?.id) {
            try {
                const { data: updated } = await sb
                    .from("customers")
                    .update({ default_address: address })
                    .eq("id", cust.id)
                    .select()
                    .single();
                return updated || cust;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        if (cust) cust.default_address = address;
        return cust;
    },

    async getCustomerOrders(phone: string) {
        const cleanPhone = phone.replace(/\D/g, "");
        const orders = await serverDb.getOrders();
        return orders.filter((o) => o.customer_phone && o.customer_phone.replace(/\D/g, "") === cleanPhone);
    },

    async getCustomerAddresses(phone: string) {
        const cleanPhone = phone.replace(/\D/g, "");
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data: cust } = await sb.from("customers").select("id").eq("phone", cleanPhone).maybeSingle();
                if (cust) {
                    const { data } = await sb.from("customer_addresses").select("*").eq("customer_id", cust.id);
                    if (data) return data;
                }
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.addresses.get(cleanPhone) || [];
    },

    async addCustomerAddress(phone: string, payload: { label?: string; address_line: string; landmark?: string; is_default?: boolean }) {
        const cleanPhone = phone.replace(/\D/g, "");
        const cust = await serverDb.quickLoginCustomer(cleanPhone);
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded()) && cust?.id) {
            try {
                const { data } = await sb
                    .from("customer_addresses")
                    .insert({
                        customer_id: cust.id,
                        label: payload.label || "Home",
                        address_line: payload.address_line,
                        landmark: payload.landmark || null,
                        is_default: Boolean(payload.is_default),
                        created_at: new Date().toISOString(),
                    })
                    .select()
                    .single();
                if (payload.is_default) {
                    await sb.from("customers").update({ default_address: payload.address_line }).eq("id", cust.id);
                }
                if (data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const list = db.addresses.get(cleanPhone) || [];
        const entry = { id: db.nextAddressId++, customer_id: cust?.id || 1, ...payload };
        list.push(entry);
        db.addresses.set(cleanPhone, list);
        return entry;
    },

    async deleteCustomerAddress(addressId: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb.from("customer_addresses").delete().eq("id", addressId);
                return { deleted: true };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        for (const [k, list] of db.addresses.entries()) {
            db.addresses.set(k, list.filter((a) => a.id !== addressId));
        }
        return { deleted: true };
    },

    async listCustomersAdmin() {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("customers").select("*").order("id", { ascending: false });
                if (data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return Array.from(db.customers.values());
    },

    // Stock & Inventory
    async getStockItems() {
        return serverDb.getMenuItems();
    },

    async getLowStockItems() {
        const items = await serverDb.getMenuItems();
        return items.filter((i) => i.track_stock && i.stock_qty <= (i.low_stock_threshold || 10));
    },

    async adjustStock(itemId: number, changeQty: number, reason: string, notes?: string) {
        const item = await serverDb.getMenuItemById(itemId);
        if (!item) return null;
        const newQty = Math.max(0, (item.stock_qty || 0) + changeQty);
        await serverDb.updateMenuStock(itemId, newQty);

        const logEntry = {
            outlet_id: 1,
            item_id: itemId,
            change_qty: changeQty,
            reason,
            notes: notes || null,
            created_at: new Date().toISOString(),
        };

        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("stock_logs").insert(logEntry).select().single();
                if (data) return { item: { ...item, stock_qty: newQty }, log: data };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const memLog = { id: db.nextStockLogId++, ...logEntry };
        db.stockLogs.push(memLog);
        return { item: { ...item, stock_qty: newQty }, log: memLog };
    },

    async getStockLogs() {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("stock_logs").select("*").order("id", { ascending: false }).limit(100);
                if (data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return [...db.stockLogs].reverse();
    },

    // Audit Logs
    async logAudit(action: string, entityType: string, entityId?: number | null, details?: any, userId?: number | null) {
        const entry = {
            outlet_id: 1,
            user_id: userId || null,
            action,
            entity_type: entityType,
            entity_id: entityId || null,
            details_json: details ? JSON.stringify(details) : null,
            created_at: new Date().toISOString(),
        };
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb.from("audit_logs").insert(entry);
                return;
            } catch {
                // non-fatal
            }
        }
        db.auditLogs.push({ id: db.nextAuditId++, ...entry });
    },

    async getAuditLogs(limit = 100) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("audit_logs").select("*").order("id", { ascending: false }).limit(limit);
                if (data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return [...db.auditLogs].reverse().slice(0, limit);
    },

    // Coupons
    async getActiveCoupons() {
        const all = await serverDb.getAllCoupons();
        return all.filter((c: any) => c.is_active);
    },

    async getAllCoupons() {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb.from("coupons").select("*").order("id", { ascending: true });
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        return db.coupons;
    },

    async createCoupon(payload: any) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data, error } = await sb
                    .from("coupons")
                    .insert({
                        outlet_id: 1,
                        code: String(payload.code).toUpperCase().trim(),
                        description: payload.description || "",
                        discount_type: payload.discount_type || "flat",
                        discount_value: Number(payload.discount_value) || 0,
                        min_order_paise: Number(payload.min_order_paise) || 0,
                        max_discount_paise: Number(payload.max_discount_paise) || 0,
                        usage_limit: Number(payload.usage_limit) || 1000,
                        times_used: 0,
                        is_active: payload.is_active !== false,
                        created_at: new Date().toISOString(),
                    })
                    .select()
                    .single();
                if (!error && data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const c = { id: db.nextCouponId++, ...payload, times_used: 0, is_active: payload.is_active !== false };
        db.coupons.push(c);
        return c;
    },

    async updateCoupon(id: number, patch: any) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                const { data } = await sb.from("coupons").update(patch).eq("id", id).select().single();
                if (data) return data;
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        const c = db.coupons.find((cp) => cp.id === id);
        if (c) Object.assign(c, patch);
        return c;
    },

    async deleteCoupon(id: number) {
        const sb = getSupabaseAdmin();
        if (sb && (await ensureSupabaseSeeded())) {
            try {
                await sb.from("coupons").delete().eq("id", id);
                return { deleted: true };
            } catch (err) {
                markSupabaseFailure(err);
            }
        }
        db.coupons = db.coupons.filter((c) => c.id !== id);
        return { deleted: true };
    },

    async validateCoupon(code: string, subtotalPaise: number) {
        const coupons = await serverDb.getActiveCoupons();
        const coupon = coupons.find((c: any) => c.code.toUpperCase() === code.toUpperCase() && c.is_active);
        if (!coupon) {
            return { valid: false, message: "Invalid or expired promo code" };
        }
        if (subtotalPaise < (coupon.min_order_paise || 0)) {
            return {
                valid: false,
                message: `Minimum order amount for this code is ₹${(coupon.min_order_paise || 0) / 100}`,
            };
        }
        let discount = 0;
        if (coupon.discount_type === "flat") {
            discount = coupon.discount_value;
        } else {
            discount = Math.round((subtotalPaise * coupon.discount_value) / 100);
            if (coupon.max_discount_paise) {
                discount = Math.min(discount, coupon.max_discount_paise);
            }
        }
        return { valid: true, discount_paise: discount, coupon };
    },

    // Analytics (Computed live from persistent orders & tables!)
    async getAnalyticsSummary() {
        const [orders, tables] = await Promise.all([serverDb.getOrders(), serverDb.getTables()]);
        const activeOrders = orders.filter((o) => o.status !== "cancelled" && o.status !== "void");
        const totalOrders = activeOrders.length;
        const totalRevenuePaise = activeOrders
            .filter((o) => o.payment_status === "paid")
            .reduce((sum, o) => sum + o.total_paise, 0);

        return {
            today_revenue_paise: totalRevenuePaise,
            today_orders_count: totalOrders,
            average_order_value_paise: totalOrders > 0 ? Math.round(totalRevenuePaise / totalOrders) : 0,
            active_tables_occupied: tables.filter((t) => t.status === "occupied").length,
            dine_in_count: activeOrders.filter((o) => o.order_type === "dine_in").length,
            delivery_count: activeOrders.filter((o) => o.order_type === "delivery").length,
        };
    },

    async getTopItems(limit = 10) {
        const orders = await serverDb.getOrders();
        const counts: Record<string, { id: number; name: string; qty: number; revenue_paise: number }> = {};
        for (const order of orders) {
            if (order.status === "cancelled" || order.status === "void") continue;
            for (const item of order.items) {
                const key = String(item.item_id || item.item_name);
                if (!counts[key]) {
                    counts[key] = { id: item.item_id || 0, name: item.item_name, qty: 0, revenue_paise: 0 };
                }
                counts[key].qty += item.qty;
                counts[key].revenue_paise += item.total_price_paise;
            }
        }
        return Object.values(counts).sort((a, b) => b.qty - a.qty).slice(0, limit);
    },

    async getRevenueOverTime() {
        const orders = await serverDb.getOrders();
        const byHour: Record<string, { hour: string; revenue_paise: number; orders_count: number }> = {};
        for (let i = 11; i <= 23; i++) {
            const h = `${String(i).padStart(2, "0")}:00`;
            byHour[h] = { hour: h, revenue_paise: 0, orders_count: 0 };
        }
        for (const order of orders) {
            if (order.payment_status === "paid" && order.status !== "cancelled" && order.status !== "void") {
                const d = new Date(order.created_at);
                const h = `${String(d.getHours()).padStart(2, "0")}:00`;
                if (byHour[h]) {
                    byHour[h].revenue_paise += order.total_paise;
                    byHour[h].orders_count += 1;
                }
            }
        }
        return Object.values(byHour);
    },

    async getPaymentMethodsBreakdown() {
        const orders = await serverDb.getOrders();
        const breakdown: Record<string, { method: string; count: number; total_paise: number }> = {
            upi: { method: "upi", count: 0, total_paise: 0 },
            cash: { method: "cash", count: 0, total_paise: 0 },
            card: { method: "card", count: 0, total_paise: 0 },
            counter: { method: "counter", count: 0, total_paise: 0 },
            cod: { method: "cod", count: 0, total_paise: 0 },
        };
        for (const order of orders) {
            if (order.status === "cancelled" || order.status === "void") continue;
            const m = order.payment_method || "counter";
            if (!breakdown[m]) breakdown[m] = { method: m, count: 0, total_paise: 0 };
            breakdown[m].count += 1;
            if (order.payment_status === "paid") breakdown[m].total_paise += order.total_paise;
        }
        return Object.values(breakdown);
    },
};
