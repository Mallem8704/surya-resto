"use client";

import { dispatchCustomerWhatsApp, getWhatsAppOrderLink } from "@/lib/whatsapp";


import React, { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
    ShoppingBag,
    Search,
    MapPin,
    Phone,
    User,
    Clock,
    Sparkles,
    CheckCircle2,
    Truck,
    ArrowRight,
    X,
    Plus,
    Minus,
    ChefHat,
    ShieldCheck,
    Navigation,
    Bike,
    Star,
    AlertCircle,
    Store,
    IndianRupee,
    PhoneCall,
    MessageSquare,
    RefreshCw,
    Flame,
    UtensilsCrossed,
    Utensils,
    SlidersHorizontal,
    UserCheck,
    LogIn,
    RotateCcw,
    Bookmark,
    QrCode,
    Smartphone,
    Info,
    LogOut,
    Tag,
    Check,
    Percent,
    Salad,
    CircleDot,
    Crown,
    Soup,
    Coffee,
} from "lucide-react";
import { getDishImage } from "@/lib/dishImages";
import { useCustomer } from "@/context/CustomerContext";
import { useOffline } from "@/context/OfflineContext";
import { CustomerAuthModal } from "@/components/customer/CustomerAuthModal";
import { RepeatOrderCard } from "@/components/customer/RepeatOrderCard";
import { api } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { useLanguage } from "@/context/LanguageContext";
import { safeStorage } from "@/lib/safeStorage";
import { useOutlet } from "@/context/OutletContext";
import { formatRupees, formatRelativeTime } from "@/lib/formatters";
import { Button } from "@/components/ui/Button";
import { LanguageToggle } from "@/components/LanguageToggle";
import { VegBadge, SpecialBadge } from "@/components/ui/Badge";
import { soundManager } from "@/lib/sound";
import { useOrderSocket } from "@/hooks/useSockets";
import { trackOrderPlaced, trackAddToCart } from "@/lib/analytics";
import {
    DishCustomizerModal,
    CustomizerItemData,
    CustomizedSelection,
    MenuItemVariantData,
    MenuItemAddonData,
} from "@/components/order/DishCustomizerModal";
import { SURYA_CATEGORIES, SURYA_MENU_ITEMS } from "@/lib/suryaMenuData";
import { MenuGridSkeleton } from "@/components/order/MenuGridSkeleton";
import { UpiPaymentModal } from "@/components/order/UpiPaymentModal";
import { SuryaSunLogo } from "@/components/SuryaSunLogo";

export function getCategoryIcon(catId: number | string, className: string = "w-3.5 h-3.5") {
    switch (Number(catId)) {
        case 1:
            return <Flame className={`${className} text-orange-500`} />;
        case 2:
            return <UtensilsCrossed className={`${className} text-amber-600`} />;
        case 3:
            return <Flame className={`${className} text-red-500`} />;
        case 4:
            return <Sparkles className={`${className} text-rose-600`} />;
        case 5:
            return <Salad className={`${className} text-emerald-600`} />;
        case 6:
            return <CircleDot className={`${className} text-amber-600`} />;
        case 7:
            return <Crown className={`${className} text-amber-500`} />;
        case 8:
            return <Soup className={`${className} text-orange-500`} />;
        case 9:
            return <Sparkles className={`${className} text-pink-500`} />;
        case 10:
            return <Coffee className={`${className} text-cyan-600`} />;
        default:
            return <Utensils className={`${className} text-espresso-700`} />;
    }
}

// Promo info type for dynamically fetched active coupons
interface PromoInfo {
    code: string;
    description: string | null;
    discount_type: string; // "flat" or "percent"
    discount_value: number; // paise for flat, percentage for percent
    min_order_paise: number;
    max_discount_paise: number | null;
}

// Helper to build display label from coupon data
function promoLabel(p: PromoInfo): string {
    if (p.discount_type === "percent") {
        const cap = p.max_discount_paise ? ` (Up to ${formatRupees(p.max_discount_paise)})` : "";
        return `${p.discount_value}% OFF${cap}`;
    }
    return `Flat ${formatRupees(p.discount_value)} OFF`;
}

interface MenuItemData extends CustomizerItemData {
    category_id: number;
    is_available?: boolean;
    is_special: boolean;
    track_stock?: boolean;
    stock_qty?: number;
}

interface CartItem {
    cartKey: string;
    item: MenuItemData;
    variant: MenuItemVariantData | null;
    addons: MenuItemAddonData[];
    qty: number;
    unitPricePaise: number;
    notes?: string;
}

interface DeliveryOrder {
    id: number;
    order_number: string;
    outlet_id: number;
    status: string;
    subtotal_paise: number;
    tax_paise: number;
    total_paise: number;
    payment_status: string;
    payment_method: string;
    customer_name?: string;
    customer_phone?: string;
    delivery_address?: string;
    delivery_status?: string;
    created_at: string;
    items: Array<{
        id: number;
        item_name: string;
        variant_name?: string | null;
        selected_addons_json?: string | null;
        qty: number;
        unit_price_paise: number;
        total_price_paise: number;
        notes?: string;
    }>;
}

interface DeliveryDishCardProps {
    item: MenuItemData;
    countInCart: number;
    language: string;
    onAddClick: (item: MenuItemData) => void;
    onUpdateQty: (cartKey: string, delta: number) => void;
}

function DeliveryDishCard({
    item,
    countInCart,
    language,
    onAddClick,
    onUpdateQty,
}: DeliveryDishCardProps) {
    const [imageError, setImageError] = useState(false);
    const [showDetails, setShowDetails] = useState(false);

    const hasVariants = Boolean(item.variants && item.variants.length > 0);
    const hasAddons = Boolean(item.addons && item.addons.length > 0);
    const isOutOfStock = item.is_available === false || (item.track_stock === true && typeof item.stock_qty === "number" && item.stock_qty <= 0);

    const displayName = language === "te" && item.name_te ? item.name_te : item.name;
    const displayDesc = item.description || "";
    const finalImageSrc = imageError ? "/dishes/3d_biryani.jpg" : getDishImage(item);

    const displayPricePaise =
        hasVariants && item.variants && item.variants[0]
            ? item.variants[0].price_paise
            : item.price_paise;

    return (
        <>
            <div
                className={`bg-white rounded-3xl border-2 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-xl transition-all duration-200 group h-full ${
                    isOutOfStock
                        ? "border-cream-200 opacity-60"
                        : "border-cream-200/90 hover:border-terracotta-400"
                }`}
            >
                {/* Dish Image Header (Matching Table Ordering 3D Cards) */}
                <div className="relative h-44 sm:h-48 bg-gradient-to-br from-cream-100 to-cream-200 overflow-hidden flex items-center justify-center">
                    <img
                        src={finalImageSrc}
                        alt={displayName}
                        onError={() => setImageError(true)}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                    />

                    {/* Veg / Non-Veg & Special Badges */}
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
                        <VegBadge isVeg={item.is_veg} showText={false} />
                        {item.is_special && <SpecialBadge />}
                        {hasVariants && (
                            <span className="text-[10px] font-bold text-white bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                                <SlidersHorizontal className="w-2.5 h-2.5 text-[#D4AF37]" />
                                Portions
                            </span>
                        )}
                    </div>

                    {/* Stock Alert Badge */}
                    {isOutOfStock && (
                        <div className="absolute top-3 right-3 z-10">
                            <span className="px-2.5 py-1 rounded-full bg-red-600/95 text-white text-[11px] font-extrabold shadow-sm">
                                Out of Stock
                            </span>
                        </div>
                    )}

                    {/* Info Button */}
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setShowDetails(true);
                        }}
                        className="absolute bottom-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-white/90 backdrop-blur-xs shadow-md flex items-center justify-center text-espresso-700 hover:text-espresso-950 hover:bg-white transition active:scale-90 cursor-pointer"
                        title="View dish details & info"
                    >
                        <Info className="w-3.5 h-3.5" />
                    </button>
                </div>

                {/* Content & Actions */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                        <div className="flex items-start justify-between gap-2 mb-1">
                            <h3 className="text-[15px] sm:text-base font-serif font-black text-espresso-950 leading-snug group-hover:text-terracotta-700 transition-colors line-clamp-1">
                                {displayName}
                            </h3>
                        </div>

                        {displayDesc && (
                            <p className="text-xs text-espresso-500 line-clamp-2 mt-1 leading-relaxed">
                                {displayDesc}
                            </p>
                        )}
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="flex items-center justify-between pt-3 mt-3 border-t border-cream-100">
                        <div>
                            <span className="text-[10px] text-espresso-400 block font-medium">
                                {hasVariants ? "Starts from" : "Price"}
                            </span>
                            <span className="text-base font-mono font-black text-espresso-950">
                                {formatRupees(displayPricePaise)}
                            </span>
                        </div>

                        {/* Add to Cart / Customizer Trigger */}
                        {isOutOfStock ? (
                            <button
                                disabled
                                className="px-3.5 py-1.5 rounded-xl bg-cream-200 text-espresso-400 text-xs font-bold cursor-not-allowed"
                            >
                                Out of Stock
                            </button>
                        ) : hasVariants || hasAddons ? (
                            <button
                                type="button"
                                onClick={() => onAddClick(item)}
                                className="px-3.5 py-2 rounded-xl bg-terracotta-50 hover:bg-terracotta-600 text-terracotta-700 hover:text-white border border-terracotta-200 hover:border-terracotta-600 font-bold text-xs shadow-2xs transition-all transform active:scale-95 flex items-center gap-1.5 cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>CUSTOMIZE</span>
                                {countInCart > 0 && (
                                    <span className="ml-1 bg-terracotta-600 text-white group-hover:bg-white group-hover:text-terracotta-700 text-[10px] font-mono font-black w-4 h-4 rounded-full flex items-center justify-center">
                                        {countInCart}
                                    </span>
                                )}
                            </button>
                        ) : countInCart > 0 ? (
                            <div
                                className="inline-flex items-center gap-1.5 p-1 rounded-xl border border-terracotta-200 bg-terracotta-50 shadow-xs"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button
                                    type="button"
                                    onClick={() => onUpdateQty(`item_${item.id}`, -1)}
                                    className="w-7 h-7 rounded-lg bg-white hover:bg-cream-100 text-espresso-800 flex items-center justify-center font-bold shadow-xs transition active:scale-90 cursor-pointer"
                                >
                                    <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-5 text-center text-sm font-black text-espresso-950 font-mono">
                                    {countInCart}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => onUpdateQty(`item_${item.id}`, 1)}
                                    className="w-7 h-7 rounded-lg text-white bg-terracotta-500 hover:bg-terracotta-600 flex items-center justify-center font-bold shadow-xs transition active:scale-90 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => onAddClick(item)}
                                className="px-4 py-2 rounded-xl bg-terracotta-500 hover:bg-terracotta-600 text-white font-bold text-xs shadow-2xs transition-all transform active:scale-95 flex items-center gap-1.5 cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>ADD</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Dish Details Modal */}
            {showDetails && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-espresso-950/60 backdrop-blur-xs animate-in fade-in"
                    onClick={() => setShowDetails(false)}
                >
                    <div
                        className="bg-white rounded-3xl max-w-sm w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-cream-300 animate-in zoom-in-95"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="px-5 py-4 bg-gradient-to-r from-terracotta-500 to-terracotta-700 text-white flex items-center justify-between sticky top-0 z-10">
                            <div>
                                <h3 className="text-base font-extrabold leading-tight">{displayName}</h3>
                                <span className="text-sm font-mono font-bold opacity-95">
                                    {formatRupees(displayPricePaise)}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowDetails(false)}
                                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 space-y-4">
                            <div className="relative h-44 rounded-2xl overflow-hidden bg-cream-100">
                                <img
                                    src={finalImageSrc}
                                    alt={displayName}
                                    className="w-full h-full object-cover"
                                />
                                <div className="absolute top-2.5 left-2.5">
                                    <VegBadge isVeg={item.is_veg} />
                                </div>
                            </div>

                            {displayDesc && (
                                <div>
                                    <h5 className="text-xs font-bold text-espresso-400 uppercase tracking-wider mb-1">
                                        Description
                                    </h5>
                                    <p className="text-xs text-espresso-700 leading-relaxed">{displayDesc}</p>
                                </div>
                            )}

                            {hasVariants && item.variants && (
                                <div>
                                    <h5 className="text-xs font-bold text-espresso-400 uppercase tracking-wider mb-1.5">
                                        Available Portions
                                    </h5>
                                    <div className="flex flex-wrap gap-1.5">
                                        {item.variants.map((v) => (
                                            <span
                                                key={v.id}
                                                className="px-2.5 py-1 rounded-lg bg-cream-100 text-espresso-800 text-xs font-medium border border-cream-200"
                                            >
                                                {v.name}: <strong className="font-mono">{formatRupees(v.price_paise)}</strong>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => {
                                    setShowDetails(false);
                                    onAddClick(item);
                                }}
                                className="w-full py-2.5 rounded-xl bg-terracotta-500 hover:bg-terracotta-600 text-white font-bold text-xs shadow-md transition cursor-pointer"
                            >
                                {hasVariants || hasAddons ? "Customize & Add to Cart" : "Add to Delivery Cart"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

function DeliveryOrderContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const toast = useToast();
    const { language, t } = useLanguage();
    const { outlet } = useOutlet();

    // Branch selection (default 2 for full menu, or 1 for grills/mandi)
    const branchParam = searchParams.get("branch");
    const [selectedBranch, setSelectedBranch] = useState<number>(branchParam ? Number(branchParam) : 2);

    // Menu state
    const [categories, setCategories] = useState<any[]>(() => SURYA_CATEGORIES as any);
    const [menuItems, setMenuItems] = useState<MenuItemData[]>(() => SURYA_MENU_ITEMS as any);
    const [selectedCategory, setSelectedCategory] = useState<number | "all">("all");
    const [vegFilter, setVegFilter] = useState<"all" | "veg" | "non_veg">("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [isLoadingMenu, setIsLoadingMenu] = useState(true);
    const { customer, isCustomerLoggedIn, loginCustomer, logoutCustomer, pastOrders, authModalOpen, setAuthModalOpen } = useCustomer();
    const { isOnline, enqueueOrder } = useOffline();
    const [showAuthModal, setShowAuthModal] = useState(false);
    const [showUpiModal, setShowUpiModal] = useState(false);
    const [pendingUpiOrder, setPendingUpiOrder] = useState<any>(null);

    // Auto-fill from logged-in customer profile
    useEffect(() => {
        if (customer) {
            if (customer.name) setCustomerName(customer.name);
            if (customer.phone) setCustomerPhone(customer.phone);
            if (customer.default_address) setDeliveryAddress(customer.default_address);
        }
    }, [customer]);

    // Handle 1-Tap Reorder
    const handleReorderPastMeal = (pastOrder: any) => {
        if (!pastOrder || !pastOrder.items) return;
        const newCartItems: CartItem[] = pastOrder.items.map((it: any) => {
            const variantObj = it.variant_id ? { id: it.variant_id, name: it.variant_name || "Variant", price_paise: 0 } : null;
            let addonsArr = [];
            if (it.selected_addons_json) {
                try { addonsArr = JSON.parse(it.selected_addons_json); } catch {}
            }
            const unitPaise = Math.round(it.total_price_paise / (it.qty || 1));
            return {
                cartKey: `reorder_${it.item_id}_${Date.now()}_${Math.random()}`,
                item: {
                    id: it.item_id,
                    name: it.item_name,
                    price_paise: unitPaise,
                    category_id: 1,
                    is_available: true,
                    is_special: false,
                    is_veg: false,
                    has_variants: !!it.variant_id,
                },
                variant: variantObj,
                addons: addonsArr,
                qty: it.qty || 1,
                unitPricePaise: unitPaise,
            };
        });

        setCart(newCartItems);
        setIsCartOpen(true);
        soundManager.playAddToCartPop();
        toast.success(`Loaded items from Order #${pastOrder.order_number} into cart!`);
    };

    // Customizer Modal State
    const [customizingItem, setCustomizingItem] = useState<MenuItemData | null>(null);

    // Cart state
    const [cart, setCart] = useState<CartItem[]>([]);
    const [isCartOpen, setIsCartOpen] = useState(false);

    // Checkout Form state
    const [customerName, setCustomerName] = useState("");
    const [couponCodeInput, setCouponCodeInput] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount_paise: number; message: string } | null>(null);
    const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
    const [availablePromos, setAvailablePromos] = useState<PromoInfo[]>([]);
    const [customerPhone, setCustomerPhone] = useState("");
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [landmark, setLandmark] = useState("");
    const [cookingNotes, setCookingNotes] = useState("");
    const [paymentMethod, setPaymentMethod] = useState<"cod" | "upi">("cod");
    const [isPlacingOrder, setIsPlacingOrder] = useState(false);

    // Active Delivery Order (for live tracking)
    const [activeOrder, setActiveOrder] = useState<DeliveryOrder | null>(null);

    // Branch / Restaurant Information
    const branch1Info = {
        id: 1,
        name: "Surya Family Restaurant",
        tagline: "Hyderabadi Biryani & Punjabi Curries",
        address: "Dhandubatu Street, Bypass road, opposite to RTC Bus Stand, Police Quarters, Kadiri",
        hours: "11:00 AM – 10:30 PM",
        badge: "Biryani & Family Dining Specialist",
        noBreakfast: false,
    };

    const currentBranchInfo = branch1Info;

    // Load saved customer contact details
    useEffect(() => {
        const savedName = safeStorage.getItem("surya_cust_name");
        const savedPhone = safeStorage.getItem("surya_cust_phone");
        const savedAddress = safeStorage.getItem("surya_cust_address");
        const savedLandmark = safeStorage.getItem("surya_cust_landmark");
        if (savedName) setCustomerName(savedName);
        if (savedPhone) setCustomerPhone(savedPhone);
        if (savedAddress) setDeliveryAddress(savedAddress);
        if (savedLandmark) setLandmark(savedLandmark);

        // Restore active order from session if exists
        const savedOrderId = safeStorage.getItem("surya_delivery_order_id", "session");
        if (savedOrderId) {
            api.getOrder(Number(savedOrderId))
                .then((ord) => {
                    if (ord && ord.status !== "cancelled" && ord.status !== "delivered") {
                        setActiveOrder(ord);
                    } else {
                        safeStorage.removeItem("surya_delivery_order_id", "session");
                    }
                })
                .catch(() => {
                    safeStorage.removeItem("surya_delivery_order_id", "session");
                });
        }
    }, []);

    // Fetch Menu for Selected Branch with resilient offline fallback
    const fetchMenu = useCallback(async () => {
        setIsLoadingMenu(true);
        try {
            const [cats, items] = await Promise.all([
                api.getCategories(true, selectedBranch).catch(() => null),
                api.getMenu(selectedBranch).catch(() => null),
            ]);
            if (Array.isArray(cats) && cats.length > 0) {
                setCategories(cats);
            } else {
                setCategories(SURYA_CATEGORIES as any);
            }
            if (Array.isArray(items) && items.length > 0) {
                setMenuItems(items);
            } else {
                setMenuItems(SURYA_MENU_ITEMS as any);
            }
        } catch (err) {
            console.warn("Using authentic Surya static menu for delivery:", err);
            setCategories(SURYA_CATEGORIES as any);
            setMenuItems(SURYA_MENU_ITEMS as any);
        } finally {
            setIsLoadingMenu(false);
        }
    }, [selectedBranch]);

    useEffect(() => {
        fetchMenu();
        // Clear category filter on branch switch
        setSelectedCategory("all");
    }, [fetchMenu]);

    // Fetch active coupons from backend on mount
    useEffect(() => {
        (async () => {
            try {
                const coupons = await api.getActiveCoupons();
                if (Array.isArray(coupons)) {
                    setAvailablePromos(coupons);
                }
            } catch (err) {
                console.warn("Could not fetch active coupons:", err);
            }
        })();
    }, []);

    // WebSocket real-time delivery tracking
    useOrderSocket(activeOrder?.id, (updatedData) => {
        if (process.env.NODE_ENV === "development") console.log("[DeliverySocket] Order updated:", updatedData);
        setActiveOrder((prev) => (prev ? { ...prev, ...updatedData } : null));
        const newStatus = updatedData.delivery_status || updatedData.status;
        if (newStatus === "preparing") {
            soundManager.playReadyChime();
            toast.info("Kitchen is preparing your fresh Surya feast!");
        } else if (newStatus === "out_for_delivery") {
            soundManager.playReadyChime();
            toast.success("Rider is on the way with your food across Kadiri!");
        } else if (newStatus === "delivered") {
            soundManager.playReadyChime();
            toast.success("Food Delivered! Enjoy your Surya feast!");
        } else if (newStatus === "cancelled") {
            toast.error("Order was cancelled. Please call restaurant at 098803 58634.");
        }
    });

    // Cart calculations with Free Delivery (₹0) and Promo Code Discounts
    const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
    const subtotalPaise = useMemo(
        () => cart.reduce((sum, item) => sum + item.unitPricePaise * item.qty, 0),
        [cart]
    );
    const discountPaise = appliedCoupon ? appliedCoupon.discount_paise : 0;
    const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);
    const taxPaise = useMemo(() => Math.round(discountedSubtotal * 0.05), [discountedSubtotal]);
    const deliveryFeePaise = 0; // 100% FREE DELIVERY across Kadiri Town
    const totalPaise = discountedSubtotal + taxPaise + deliveryFeePaise;

    // Promo code validation & application (WELCOME50, BIRYANI10, SURYA100)
    const handleApplyCoupon = async (codeToApply?: string) => {
        const rawCode = (codeToApply || couponCodeInput).trim().toUpperCase();
        if (!rawCode) {
            toast.error("Please enter a promo code");
            return;
        }

        setIsValidatingCoupon(true);
        try {
            let validatedDiscountPaise = 0;
            let validatedMessage = "";

            try {
                const res = await api.validateCoupon({
                    code: rawCode,
                    subtotal_paise: subtotalPaise,
                    outlet_id: selectedBranch,
                });
                if (res && res.valid && typeof res.discount_paise === "number") {
                    validatedDiscountPaise = res.discount_paise;
                    validatedMessage = res.message || `Code ${rawCode} applied!`;
                } else if (res && !res.valid) {
                    toast.error(res.message || `Code ${rawCode} is invalid or requirements not met`);
                    setIsValidatingCoupon(false);
                    return;
                }
            } catch {
                // Offline fallback against fetched active promos list
                const localPromo = availablePromos.find((p) => p.code === rawCode);
                if (!localPromo) {
                    toast.error(`Invalid promo code "${rawCode}".`);
                    setIsValidatingCoupon(false);
                    return;
                }

                if (subtotalPaise < localPromo.min_order_paise) {
                    toast.error(
                        `Code ${localPromo.code} requires minimum order of ${formatRupees(localPromo.min_order_paise)}`
                    );
                    setIsValidatingCoupon(false);
                    return;
                }

                let calcDisc = 0;
                if (localPromo.discount_type === "flat") {
                    calcDisc = Math.min(localPromo.discount_value, subtotalPaise);
                } else if (localPromo.discount_type === "percent") {
                    calcDisc = Math.round((subtotalPaise * localPromo.discount_value) / 100);
                    if (localPromo.max_discount_paise) {
                        calcDisc = Math.min(calcDisc, localPromo.max_discount_paise);
                    }
                }
                validatedDiscountPaise = calcDisc;
                validatedMessage = `${promoLabel(localPromo)} applied!`;
            }

            if (validatedDiscountPaise > 0) {
                setAppliedCoupon({
                    code: rawCode,
                    discount_paise: validatedDiscountPaise,
                    message: validatedMessage,
                });
                setCouponCodeInput(rawCode);
                soundManager.playOrderPlacedSuccess();
                toast.success(`Success! ${rawCode}: Saved ${formatRupees(validatedDiscountPaise)}!`);
            } else {
                toast.error(`Coupon ${rawCode} is not applicable on current cart value.`);
            }
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    const handleRemoveCoupon = () => {
        setAppliedCoupon(null);
        setCouponCodeInput("");
        toast.info("Promo code removed");
    };

    // Auto re-validate / adjust coupon discount if cart items change
    useEffect(() => {
        if (!appliedCoupon) return;
        const promo = availablePromos.find((p) => p.code === appliedCoupon.code);
        if (promo && subtotalPaise < promo.min_order_paise) {
            setAppliedCoupon(null);
            toast.warning(`Coupon ${promo.code} removed (minimum order was ${formatRupees(promo.min_order_paise)})`);
        } else if (promo && promo.discount_type === "percent") {
            let newDisc = Math.round((subtotalPaise * promo.discount_value) / 100);
            if (promo.max_discount_paise) newDisc = Math.min(newDisc, promo.max_discount_paise);
            setAppliedCoupon((prev) => prev ? { ...prev, discount_paise: newDisc } : null);
        }
    }, [subtotalPaise, appliedCoupon?.code, availablePromos]);

    // Handle Add to Cart Button Click on Dish Card
    const handleDishCardClick = (item: MenuItemData) => {
        const hasVariants = item.variants && item.variants.length > 0;
        const hasAddons = item.addons && item.addons.length > 0;

        if (hasVariants || hasAddons) {
            // Open customization modal
            setCustomizingItem(item);
        } else {
            // Direct add to cart
            const cartKey = `item_${item.id}`;
            setCart((prev) => {
                const existing = prev.find((ci) => ci.cartKey === cartKey);
                if (existing) {
                    return prev.map((ci) => (ci.cartKey === cartKey ? { ...ci, qty: ci.qty + 1 } : ci));
                }
                return [
                    ...prev,
                    {
                        cartKey,
                        item,
                        variant: null,
                        addons: [],
                        qty: 1,
                        unitPricePaise: item.price_paise,
                    },
                ];
            });
            soundManager.playAddToCartPop();
            toast.success(`Added ${item.name} to delivery cart`);
        }
    };

    // Callback from DishCustomizerModal
    const handleCustomizedAddToCart = (customized: CustomizedSelection) => {
        const variantId = customized.variant?.id || "base";
        const addonIdsKey = customized.addons.map((a) => a.id).sort().join("-");
        const cartKey = `item_${customized.item.id}_v_${variantId}_a_${addonIdsKey}`;

        const unitPaise =
            (customized.variant ? customized.variant.price_paise : customized.item.price_paise) +
            customized.addons.reduce((sum, a) => sum + a.price_paise, 0);

        setCart((prev) => {
            const existing = prev.find((ci) => ci.cartKey === cartKey);
            if (existing) {
                return prev.map((ci) =>
                    ci.cartKey === cartKey ? { ...ci, qty: ci.qty + customized.qty } : ci
                );
            }
            return [
                ...prev,
                {
                    cartKey,
                    item: customized.item as MenuItemData,
                    variant: customized.variant,
                    addons: customized.addons,
                    qty: customized.qty,
                    unitPricePaise: unitPaise,
                    notes: customized.notes || undefined,
                },
            ];
        });

        soundManager.playAddToCartPop();
        toast.success(
            `Added ${customized.item.name} ${customized.variant ? `(${customized.variant.name})` : ""} to cart`
        );
    };

    // Update quantity by cartKey
    const handleUpdateCartQty = (cartKey: string, delta: number) => {
        setCart((prev) =>
            prev
                .map((ci) => {
                    if (ci.cartKey === cartKey) {
                        const newQty = ci.qty + delta;
                        return newQty > 0 ? { ...ci, qty: newQty } : null;
                    }
                    return ci;
                })
                .filter(Boolean) as CartItem[]
        );
        soundManager.playAddToCartPop();
    };

    // Filter menu items
    const filteredItems = useMemo(() => {
        return menuItems.filter((item) => {
            if (selectedCategory !== "all" && item.category_id !== selectedCategory) return false;
            if (vegFilter === "veg" && !item.is_veg) return false;
            if (vegFilter === "non_veg" && item.is_veg) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                return item.name.toLowerCase().includes(q) || (item.description || "").toLowerCase().includes(q);
            }
            return true;
        });
    }, [menuItems, selectedCategory, vegFilter, searchQuery]);

    // Group items by category for the full delivery menu view
    const groupedByCategory = useMemo(() => {
        return categories
            .map((cat) => ({
                category: cat,
                categoryId: cat.id,
                items: filteredItems.filter((i) => i.category_id === cat.id),
            }))
            .filter((g) => g.items.length > 0);
    }, [categories, filteredItems]);

    // Place Delivery Order with Idempotency Key
    const handlePlaceDeliveryOrder = async (e: React.FormEvent) => {
        e.preventDefault();

        if (cart.length === 0) {
            toast.error("Your delivery cart is empty");
            return;
        }

        // Seamless zero-friction guest checkout: auto-authenticate after phone validation below

        let phoneClean = (customerPhone.trim() || customer?.phone || "").replace(/\D/g, "");
        if (phoneClean.startsWith("91") && phoneClean.length === 12) {
            phoneClean = phoneClean.slice(2);
        }

        if (phoneClean.length !== 10 || !/^[6-9]\d{9}$/.test(phoneClean)) {
            toast.error("Please enter a valid 10-digit Indian mobile number (starting with 6-9)");
            return;
        }

        const trimmedAddress = deliveryAddress.trim();
        if (!trimmedAddress || trimmedAddress.length < 8) {
            toast.error("Please enter complete delivery address with House/Flat No. & Street in Kadiri");
            return;
        }

        const addressHasKadiri = /kadiri/i.test(trimmedAddress);
        const fullAddress = landmark.trim()
            ? `${trimmedAddress}, Landmark: ${landmark.trim()}${addressHasKadiri ? "" : ", Kadiri"}`
            : `${trimmedAddress}${addressHasKadiri ? "" : ", Kadiri"}`;

        setIsPlacingOrder(true);
        try {
            // Auto-login / register customer seamlessly using their checkout phone & name
            if (!isCustomerLoggedIn) {
                try {
                    const authRes = await api.quickLoginCustomer({
                        phone: phoneClean,
                        name: customerName.trim() || undefined,
                    });
                    if (authRes?.access_token && authRes?.customer) {
                        loginCustomer(authRes.access_token, authRes.customer);
                    }
                } catch {
                    // Non-blocking: order can still proceed as guest delivery
                }
            }
            // Generate client-side UUID idempotency key to prevent double submit
            const idempotencyKey =
                typeof crypto !== "undefined" && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `idemp_${Math.random().toString(36).substring(2)}_${Date.now()}`;

            const payload = {
                outlet_id: selectedBranch,
                idempotency_key: idempotencyKey,
                order_type: "delivery" as const,
                customer_name: customerName.trim() || "Customer",
                customer_phone: phoneClean,
                delivery_address: fullAddress,
                customer_notes: cookingNotes.trim() || undefined,
                coupon_code: appliedCoupon?.code,
                payment_method: paymentMethod,
                items: cart.map((ci) => ({
                    item_id: ci.item.id,
                    variant_id: ci.variant?.id,
                    addon_ids: ci.addons.map((a) => a.id),
                    qty: ci.qty,
                    notes: ci.notes,
                })),
            };

            let createdOrder;
            if (!isOnline) {
                const queueId = await enqueueOrder(payload, "delivery");
                soundManager.playOrderPlacedSuccess();
                toast.success(`You are currently offline. Order #${queueId} has been safely queued and will auto-submit when connected!`);
                createdOrder = {
                    id: Date.now(),
                    order_number: `OFFLINE-${queueId.slice(-6).toUpperCase()}`,
                    outlet_id: selectedBranch,
                    status: "placed",
                    subtotal_paise: subtotalPaise,
                    discount_paise: discountPaise,
                    coupon_code: appliedCoupon?.code,
                    tax_paise: taxPaise,
                    total_paise: totalPaise,
                    payment_status: "pending",
                    payment_method: paymentMethod,
                    customer_name: customerName.trim() || "Customer",
                    customer_phone: phoneClean,
                    delivery_address: fullAddress,
                    delivery_status: "pending",
                    created_at: new Date().toISOString(),
                    items: cart.map((ci) => ({
                        id: Math.random(),
                        item_name: ci.item.name,
                        variant_name: ci.variant?.name,
                        selected_addons_json: JSON.stringify(ci.addons),
                        qty: ci.qty,
                        unit_price_paise: ci.unitPricePaise,
                        total_price_paise: ci.unitPricePaise * ci.qty,
                        notes: ci.notes,
                    })),
                };
            } else {
                createdOrder = await api.createOrder(payload);
                soundManager.playOrderPlacedSuccess();
                toast.success(`Delivery Order #${createdOrder.order_number} Placed Successfully!`);
            }

            trackOrderPlaced({
                orderNumber: createdOrder.order_number,
                orderType: "delivery",
                totalRupees: (createdOrder.total_paise || totalPaise) / 100,
                customerPhone: phoneClean,
                paymentMethod: paymentMethod,
                items: cart.map((ci) => ({
                    name: ci.item.name,
                    priceRupees: ci.unitPricePaise / 100,
                    qty: ci.qty,
                    variant: ci.variant?.name,
                })),
            });

            // Auto-login & persist customer profile and address (Zero OTP / Zero Cost)
            safeStorage.setItem("surya_cust_name", customerName.trim());
            safeStorage.setItem("surya_cust_phone", phoneClean);
            safeStorage.setItem("surya_cust_address", deliveryAddress.trim());
            safeStorage.setItem("surya_cust_landmark", landmark.trim());
            safeStorage.setItem("surya_delivery_order_id", String(createdOrder.id), "session");

            if (isCustomerLoggedIn && deliveryAddress.trim()) {
                const alreadyExists = customer?.addresses?.some(
                    (a) => a.address_line.toLowerCase().trim() === deliveryAddress.trim().toLowerCase()
                );
                if (!alreadyExists) {
                    api.addCustomerAddress({
                        label: customer?.addresses && customer.addresses.length > 0 ? `Location ${customer.addresses.length + 1}` : "Home",
                        address_line: deliveryAddress.trim(),
                        landmark: landmark.trim() || undefined,
                        is_default: !customer?.addresses || customer.addresses.length === 0,
                    }).catch(() => {});
                }
            }

            setCart([]);
            setIsCartOpen(false);
            setActiveOrder(createdOrder);

            if (paymentMethod === "upi") {
                setPendingUpiOrder(createdOrder);
                setShowUpiModal(true);
            }
        } catch (err: any) {
            toast.error(err.message || "Failed to place delivery order. Please try again.");
        } finally {
            setIsPlacingOrder(false);
        }
    };

    // ── LIVE TRACKING VIEW ──────────────────────────────────────────────────
    if (activeOrder) {
        const orderStatus = activeOrder.status || "placed";
        const steps = [
            { key: "placed", title: "Order Confirmed", desc: "Restaurant accepted your order", icon: CheckCircle2 },
            { key: "preparing", title: "Kitchen Preparing", desc: "Chef is cooking your fresh authentic Biryani & Curries", icon: ChefHat },
            { key: "out_for_delivery", title: "Rider on the Way", desc: "Delivery rider dispatched across Kadiri", icon: Bike },
            { key: "delivered", title: "Delivered", desc: "Enjoy your authentic Surya Family Restaurant feast!", icon: Sparkles },
        ];

        const statusRank: Record<string, number> = {
            placed: 0,
            accepted: 1,
            preparing: 1,
            ready: 2,
            out_for_delivery: 2,
            served: 3,
            delivered: 3,
        };

        const currentRank = statusRank[orderStatus] ?? 0;

        return (
            <div className="min-h-screen bg-cream-50/50 pb-20">
                {/* Header */}
                <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-terracotta-100 px-4 py-3 shadow-xs">
                    <div className="max-w-3xl mx-auto flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-terracotta-500/10 flex items-center justify-center text-terracotta-600">
                                <Bike className="w-5 h-5" />
                            </div>
                            <div>
                                <h1 className="text-base font-serif font-black text-espresso-950">
                                    Surya Live Delivery Tracker
                                </h1>
                                <p className="text-xs text-espresso-500 font-mono">
                                    Order #{activeOrder.order_number} &bull; {currentBranchInfo.name}
                                </p>
                            </div>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                                safeStorage.removeItem("surya_delivery_order_id", "session");
                                setActiveOrder(null);
                            }}
                            className="text-xs"
                        >
                            Order More Dishes
                        </Button>
                    </div>
                </header>

                <main className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
                    {/* Instant WhatsApp Notification to Restaurant Counter (Ensures Kitchen Never Misses Order) */}
                    <div className="bg-emerald-50 border-2 border-emerald-400 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md">
                        <div className="flex items-center gap-3.5">
                            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow">
                                <PhoneCall className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="font-serif font-black text-sm sm:text-base text-emerald-950 flex items-center gap-2">
                                    <span>Instant WhatsApp Order Confirmation</span>
                                    <span className="text-[10px] bg-emerald-200 text-emerald-900 font-bold px-2 py-0.5 rounded-full uppercase">Priority Kitchen Alert</span>
                                </h4>
                                <p className="text-xs text-emerald-800 mt-0.5">
                                    Send order details directly to Surya Restaurant WhatsApp (<strong>098803 58634</strong>) to ensure immediate kitchen preparation.
                                </p>
                            </div>
                        </div>
                        <a
                            href={getWhatsAppOrderLink({
                                orderId: activeOrder.order_number,
                                orderType: "delivery",
                                customerName: activeOrder.customer_name || "Valued Customer",
                                customerPhone: activeOrder.customer_phone || "",
                                deliveryAddress: activeOrder.delivery_address || "",
                                items: (activeOrder.items || []).map((it: any) => ({
                                    name: it.item_name || it.menu_item?.name || "Dish",
                                    qty: it.qty || 1,
                                    price_paise: it.unit_price_paise || it.total_price_paise || 0,
                                    variant_name: it.variant_name,
                                    notes: it.notes,
                                })),
                                subtotalPaise: activeOrder.subtotal_paise || activeOrder.total_paise || 0,
                                totalPaise: activeOrder.total_paise || 0,
                                paymentPreference: activeOrder.payment_method === "upi" ? "upi" : "cod",
                            }, "919880358634")}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer shrink-0"
                        >
                            <PhoneCall className="w-4 h-4" />
                            <span>Notify Kitchen on WhatsApp</span>
                        </a>
                    </div>

                    {/* Live Tracker Status Card */}
                    <div className="bg-gradient-to-br from-espresso-950 via-espresso-900 to-terracotta-950 text-white rounded-3xl p-4 sm:p-8 shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-44 h-44 rounded-full bg-saffron-500/10 blur-2xl pointer-events-none" />

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6 mb-6">
                            <div>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-saffron-500/20 text-saffron-300 border border-saffron-500/30">
                                    <span className="w-2 h-2 rounded-full bg-saffron-400 animate-ping" />
                                    100% Free Home Delivery (Kadiri)
                                </span>
                                <h2 className="text-2xl sm:text-3xl font-serif font-black text-white mt-2">
                                    {orderStatus === "delivered"
                                        ? "Delivered & Enjoyed!"
                                        : orderStatus === "out_for_delivery"
                                        ? "Rider Dispatched"
                                        : orderStatus === "preparing"
                                        ? "Sizzling in Kitchen"
                                        : "Order Placed & Accepted"}
                                </h2>
                                <p className="text-xs text-cream-200/80 mt-1">
                                    Estimated Delivery: <strong className="text-saffron-300">25–35 mins</strong> within Kadiri limits
                                </p>
                            </div>
                            <div className="text-right shrink-0">
                                <div className="text-2xl font-mono font-black text-saffron-400">
                                    {formatRupees(activeOrder.total_paise)}
                                </div>
                                <div className="text-xs text-cream-300">
                                    Payment: <span className="uppercase font-bold text-white">{activeOrder.payment_method}</span> ({activeOrder.payment_status})
                                </div>
                            </div>
                        </div>

                        {/* UPI Payment Action Banner if payment pending and method is upi */}
                        {activeOrder.payment_status === "pending" && activeOrder.payment_method === "upi" && (
                            <div className="p-4 rounded-2xl bg-gradient-to-r from-saffron-500/20 via-amber-500/15 to-saffron-500/20 border-2 border-saffron-400 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-saffron-400 text-espresso-950 flex items-center justify-center font-black shrink-0 shadow-md">
                                        <Smartphone className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-extrabold text-white flex items-center gap-2">
                                            <span>UPI Payment Option</span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-saffron-400 text-espresso-950 font-black">
                                                PENDING
                                            </span>
                                        </div>
                                        <p className="text-xs text-cream-200/80 mt-0.5">
                                            Pay <strong className="text-saffron-300">{formatRupees(activeOrder.total_paise)}</strong> instantly via GPay, PhonePe, PayTM, or QR code
                                        </p>
                                    </div>
                                </div>

                                <button
                                    onClick={() => {
                                        setPendingUpiOrder(activeOrder);
                                        setShowUpiModal(true);
                                    }}
                                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-saffron-400 to-amber-500 hover:from-saffron-300 hover:to-amber-400 text-espresso-950 font-black text-xs uppercase tracking-wider transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                                >
                                    <QrCode className="w-4 h-4" />
                                    <span>OPEN UPI PAYMENT OPTION</span>
                                </button>
                            </div>
                        )}

                        {/* 4 Step Timeline */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                            {steps.map((step, idx) => {
                                const Icon = step.icon;
                                const isDone = idx <= currentRank;
                                const isCurrent = idx === currentRank;

                                return (
                                    <div
                                        key={step.key}
                                        className={`rounded-2xl p-3.5 border transition-all ${
                                            isCurrent
                                                ? "bg-saffron-500/20 border-saffron-400/80 shadow-md shadow-saffron-500/10"
                                                : isDone
                                                ? "bg-white/10 border-white/20"
                                                : "bg-white/5 border-white/5 opacity-50"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 mb-2">
                                            <div
                                                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                                    isDone ? "bg-saffron-400 text-espresso-950 font-bold" : "bg-white/10 text-white"
                                                }`}
                                            >
                                                <Icon className="w-4 h-4" />
                                            </div>
                                            <span className="text-[10px] font-mono font-bold text-cream-300">
                                                0{idx + 1}
                                            </span>
                                        </div>
                                        <h4 className="text-xs font-bold text-white leading-tight">{step.title}</h4>
                                        <p className="text-[10px] text-cream-200/70 mt-0.5 leading-snug">{step.desc}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Delivery & Customer Info */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Address Card */}
                        <div className="bg-white rounded-2xl p-5 border border-terracotta-100 shadow-xs space-y-3">
                            <h3 className="text-xs font-black uppercase tracking-wider text-espresso-500 flex items-center gap-1.5">
                                <MapPin className="w-4 h-4 text-terracotta-600" />
                                Kadiri Drop-off Location
                            </h3>
                            <div className="bg-cream-50/60 rounded-xl p-3 border border-terracotta-100/60 text-xs">
                                <p className="font-bold text-espresso-900 text-sm mb-1">{activeOrder.customer_name || "Customer"}</p>
                                <p className="text-espresso-700 leading-relaxed">{activeOrder.delivery_address}</p>
                                <p className="text-terracotta-700 font-mono font-bold mt-2 flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5" /> +91 {activeOrder.customer_phone}
                                </p>
                            </div>
                        </div>

                        {/* Order Items Card */}
                        <div className="bg-white rounded-2xl p-5 border border-terracotta-100 shadow-xs space-y-3">
                            <h3 className="text-xs font-black uppercase tracking-wider text-espresso-500 flex items-center gap-1.5">
                                <ShoppingBag className="w-4 h-4 text-terracotta-600" />
                                Ordered Dishes ({activeOrder.items?.length || 0})
                            </h3>
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                {activeOrder.items?.map((it) => {
                                    let addonsList: Array<{ name: string; price_paise: number }> = [];
                                    if (it.selected_addons_json) {
                                        try {
                                            addonsList = JSON.parse(it.selected_addons_json);
                                        } catch {}
                                    }

                                    return (
                                        <div key={it.id} className="flex flex-col py-1.5 border-b border-terracotta-50 last:border-0 text-xs">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono font-bold text-terracotta-700 bg-terracotta-50 px-1.5 py-0.5 rounded">
                                                        {it.qty}x
                                                    </span>
                                                    <span className="font-bold text-espresso-900">{it.item_name}</span>
                                                    {it.variant_name && (
                                                        <span className="text-[10px] bg-saffron-100 text-saffron-900 font-bold px-1.5 py-0.2 rounded-md">
                                                            {it.variant_name}
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="font-mono font-bold text-espresso-900">
                                                    {formatRupees(it.total_price_paise)}
                                                </span>
                                            </div>
                                            {addonsList.length > 0 && (
                                                <div className="text-[10px] text-espresso-500 pl-6 mt-0.5">
                                                    + {addonsList.map((a) => a.name).join(", ")}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* 5-Star Google Review Booster & WhatsApp Feedback */}
                    <div className="bg-gradient-to-r from-amber-50 via-saffron-50 to-amber-100/60 rounded-3xl p-6 border-2 border-amber-300 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md shrink-0">
                                <Star className="w-7 h-7 fill-white" />
                            </div>
                            <div>
                                <h4 className="text-base font-serif font-black text-espresso-950 flex items-center gap-2">
                                    <span>Loved your Surya Feast?</span>
                                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold border border-amber-300">
                                        Special Treat
                                    </span>
                                </h4>
                                <p className="text-xs text-espresso-700 mt-0.5">
                                    Leave a 5-Star rating on Google Maps & show it on your next visit for a complimentary dessert or special discount!
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
                            <a
                                href="https://maps.app.goo.gl/mx51L23iDJuwmThY8"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs shadow-md text-center transition flex items-center justify-center gap-1.5"
                            >
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>Rate on Google</span>
                            </a>

                            <button
                                onClick={() => dispatchCustomerWhatsApp(activeOrder, outlet)}
                                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>Share Invoice</span>
                            </button>

                            <a
                                href="https://wa.me/919880358634?text=Hi%20Surya%20Restaurant%2C%20regarding%20my%20delivery%20order"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-1.5"
                            >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>WhatsApp Surya</span>
                            </a>
                        </div>
                    </div>
                </main>

                {/* Dynamic UPI Payment Modal */}
                {showUpiModal && pendingUpiOrder && (
                    <UpiPaymentModal
                        isOpen={showUpiModal}
                        onClose={() => setShowUpiModal(false)}
                        orderId={pendingUpiOrder.id}
                        orderNumber={pendingUpiOrder.order_number}
                        totalPaise={pendingUpiOrder.total_paise}
                        customerPhone={pendingUpiOrder.customer_phone || customerPhone}
                        onPaymentSuccess={(updated) => {
                            setActiveOrder((prev: any) =>
                                prev ? { ...prev, payment_status: "paid" } : prev
                            );
                        }}
                        onSwitchToCash={() => {
                            setShowUpiModal(false);
                            setActiveOrder((prev: any) =>
                                prev ? { ...prev, payment_method: "cash" } : prev
                            );
                            toast.info("Switched to Cash on Delivery (COD)");
                        }}
                    />
                )}
            </div>
        );
    }

    // ── MAIN MENU & ORDERING VIEW ───────────────────────────────────────────
    return (
        <div className="min-h-screen bg-[#FDFBF7] pb-28">
            {/* Top Sticky Header — Clean & Direct Link to Home */}
            <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-cream-200 shadow-xs">
                <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
                    {/* Logo & Brand Link */}
                    <Link href="/" className="flex items-center gap-2.5 hover:opacity-90 transition min-w-0 shrink">
                        <SuryaSunLogo size={36} className="shrink-0" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black uppercase tracking-wider text-amber-800 block truncate">
                                    Surya Restaurant
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full hidden sm:inline-block">
                                    Delivery
                                </span>
                            </div>
                            <span className="text-[10px] text-espresso-500 font-medium block truncate">
                                Opp. RTC Bus Stand, Kadiri
                            </span>
                        </div>
                    </Link>

                    {/* Right Controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <LanguageToggle />

                        {isCustomerLoggedIn ? (
                            <button
                                onClick={() => setShowAuthModal(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-bold text-xs hover:bg-amber-100 transition cursor-pointer"
                            >
                                <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                                <span className="hidden sm:inline">Hi, {customer?.name || customer?.phone}</span>
                            </button>
                        ) : (
                            <button
                                onClick={() => setShowAuthModal(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cream-100 hover:bg-cream-200 border border-cream-300 text-espresso-900 font-bold text-xs transition cursor-pointer"
                            >
                                <LogIn className="w-3.5 h-3.5 text-espresso-700" />
                                <span className="hidden sm:inline">Login</span>
                            </button>
                        )}

                        <button
                            onClick={() => setIsCartOpen(true)}
                            className="relative flex items-center gap-1.5 bg-terracotta-500 hover:bg-terracotta-600 text-white px-3.5 py-1.5 rounded-xl font-bold text-xs shadow-sm transition-all transform active:scale-95 cursor-pointer"
                        >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Cart</span>
                            {cartCount > 0 && (
                                <span className="bg-white text-terracotta-700 text-[10px] font-black font-mono w-4 h-4 rounded-full flex items-center justify-center">
                                    {cartCount}
                                </span>
                            )}
                            {cartCount > 0 && (
                                <span className="hidden sm:inline font-mono font-black border-l border-white/30 pl-1.5">
                                    {formatRupees(totalPaise)}
                                </span>
                            )}
                        </button>
                    </div>
                </div>
            </header>

            {/* 1-Tap Repeat Order Card for Logged In Customer */}
            {isCustomerLoggedIn && pastOrders && pastOrders.length > 0 && (
                <div className="max-w-5xl mx-auto px-4 pt-3">
                    <RepeatOrderCard pastOrders={pastOrders} onReorder={handleReorderPastMeal} />
                </div>
            )}

            {/* Delivery Service Banner (Single Source of Truth, Non-Redundant) */}
            <div className="max-w-5xl mx-auto px-4 pt-4 pb-1">
                <div className="p-3.5 rounded-2xl bg-white border border-amber-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-800 flex items-center justify-center shrink-0">
                            <Bike className="w-5 h-5 text-amber-600" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-espresso-950">100% Free Doorstep Delivery in Kadiri Town</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200/60 flex items-center gap-1">
                                    <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                                    4.8 (69+ Google Reviews)
                                </span>
                            </div>
                            <p className="text-[11px] text-espresso-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span>30–40 Mins</span>
                                <span>&bull;</span>
                                <span>0 Delivery Charges</span>
                                <span>&bull;</span>
                                <a href="tel:+919880358634" className="text-amber-800 font-bold hover:underline inline-flex items-center gap-0.5">
                                    <Phone className="w-2.5 h-2.5 text-amber-700" />
                                    098803 58634
                                </a>
                            </p>
                        </div>
                    </div>

                    <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full font-bold self-start sm:self-center shrink-0 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Open &bull; 11:00 AM – 10:30 PM
                    </span>
                </div>
            </div>

            {/* Search & Veg/Non-Veg Filter Bar */}
            <div className="max-w-5xl mx-auto px-4 py-3">
                <div className="flex flex-col sm:flex-row gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-espresso-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                                language === "te"
                                    ? "బిర్యానీ, పంజాబీ కర్రీలు, స్టార్టర్స్, రోటీల కోసం వెతకండి..."
                                    : "Search chicken biryani, punjabi curry, starters, naan..."
                            }
                            className="w-full pl-10 pr-4 py-2.5 text-xs bg-white border border-terracotta-100 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-terracotta-500 shadow-xs text-espresso-900 placeholder:text-espresso-400"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery("")}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-espresso-400 hover:text-espresso-700"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Veg / Non-Veg Toggle Filter */}
                    <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-terracotta-100 shrink-0">
                        <button
                            onClick={() => setVegFilter("all")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                vegFilter === "all" ? "bg-espresso-900 text-white" : "text-espresso-600 hover:bg-cream-100"
                            }`}
                        >
                            All
                        </button>
                        <button
                            onClick={() => setVegFilter("veg")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                vegFilter === "veg" ? "bg-emerald-600 text-white" : "text-emerald-700 hover:bg-emerald-50"
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            Veg
                        </button>
                        <button
                            onClick={() => setVegFilter("non_veg")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                vegFilter === "non_veg" ? "bg-terracotta-600 text-white" : "text-terracotta-700 hover:bg-terracotta-50"
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-terracotta-600" />
                            Non-Veg
                        </button>
                    </div>
                </div>
            </div>

            {/* Category Pills (Horizontal Scroll) */}
            <div className="sticky top-[52px] sm:top-[56px] z-20 bg-[#FDFBF7]/95 backdrop-blur-md py-2.5 border-b border-cream-200/80 shadow-2xs">
                <div className="max-w-5xl mx-auto px-3 sm:px-4 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
                    <button
                        onClick={() => setSelectedCategory("all")}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all duration-200 flex items-center gap-1.5 shrink-0 cursor-pointer ${
                            selectedCategory === "all"
                                ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25 scale-[1.02]"
                                : "bg-white text-espresso-800 border border-cream-300 hover:bg-cream-100 shadow-2xs"
                        }`}
                    >
                        <Utensils className="w-3.5 h-3.5" />
                        <span>{language === "te" ? "అన్నీ (ఆల్ కేటగిరీలు)" : "All Dishes"}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                            selectedCategory === "all" ? "bg-white/20 text-white" : "bg-cream-100 text-espresso-600"
                        }`}>
                            {menuItems.length}
                        </span>
                    </button>
                    {categories.map((cat) => {
                        const count = menuItems.filter((i) => i.category_id === cat.id).length;
                        const isSelected = selectedCategory === cat.id;

                        return (
                            <button
                                key={cat.id}
                                onClick={() => setSelectedCategory(cat.id)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all duration-200 flex items-center gap-1.5 shrink-0 cursor-pointer ${
                                    isSelected
                                        ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25 scale-[1.02]"
                                        : "bg-white text-espresso-800 border border-cream-300 hover:bg-cream-100 shadow-2xs"
                                }`}
                            >
                                <span>{getCategoryIcon(cat.id, "w-3.5 h-3.5")}</span>
                                <span>{language === "te" && cat.name_te ? cat.name_te : cat.name}</span>
                                {count > 0 && (
                                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                        isSelected ? "bg-white/20 text-white" : "bg-cream-100 text-espresso-600"
                                    }`}>
                                        {count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Dishes Grid */}
            <main className="max-w-5xl mx-auto px-4 py-6">
                {isLoadingMenu ? (
                    <MenuGridSkeleton count={6} />
                ) : filteredItems.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-terracotta-100 max-w-md mx-auto my-8">
                        <UtensilsCrossed className="w-12 h-12 text-espresso-300 mx-auto mb-3" />
                        <h3 className="text-base font-bold text-espresso-950">No dishes found</h3>
                        <p className="text-xs text-espresso-500 mt-1">Try clearing your filters or search keywords.</p>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                                setSelectedCategory("all");
                                setVegFilter("all");
                                setSearchQuery("");
                            }}
                            className="mt-4"
                        >
                            Reset Filters
                        </Button>
                    </div>
                ) : selectedCategory === "all" && !searchQuery.trim() ? (
                    /* ═══ GROUPED BY CATEGORY (Consistent with Table Ordering) ═══ */
                    <div className="space-y-10">
                        {groupedByCategory.map((group) => (
                            <section key={group.categoryId} className="space-y-4">
                                <div className="flex items-center gap-3 border-b border-terracotta-100/80 pb-2">
                                    <div className="w-8 h-8 rounded-xl bg-terracotta-500/10 flex items-center justify-center text-terracotta-700 font-black">
                                        <UtensilsCrossed className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-serif font-black text-espresso-950">
                                            {language === "te" && group.category.name_te
                                                ? group.category.name_te
                                                : group.category.name}
                                        </h2>
                                        <p className="text-xs text-espresso-400">
                                            {group.items.length} {group.items.length === 1 ? "dish" : "dishes"} available for delivery
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                    {group.items.map((item) => {
                                        const countInCart = cart
                                            .filter((ci) => ci.item.id === item.id)
                                            .reduce((sum, ci) => sum + ci.qty, 0);

                                        return (
                                            <DeliveryDishCard
                                                key={item.id}
                                                item={item}
                                                countInCart={countInCart}
                                                language={language}
                                                onAddClick={handleDishCardClick}
                                                onUpdateQty={handleUpdateCartQty}
                                            />
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                    </div>
                ) : (
                    /* ═══ FILTERED / SEARCH GRID ═══ */
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {filteredItems.map((item) => {
                            const countInCart = cart
                                .filter((ci) => ci.item.id === item.id)
                                .reduce((sum, ci) => sum + ci.qty, 0);

                            return (
                                <DeliveryDishCard
                                    key={item.id}
                                    item={item}
                                    countInCart={countInCart}
                                    language={language}
                                    onAddClick={handleDishCardClick}
                                    onUpdateQty={handleUpdateCartQty}
                                />
                            );
                        })}
                    </div>
                )}
            </main>

                        {/* Customer Login Modal */}
            <CustomerAuthModal
                isOpen={showAuthModal || authModalOpen}
                onClose={() => {
                    setShowAuthModal(false);
                    setAuthModalOpen(false);
                }}
            />

            {/* Customization Modal */}
            <DishCustomizerModal
                isOpen={!!customizingItem}
                item={customizingItem}
                language={language}
                onClose={() => setCustomizingItem(null)}
                onAddToCart={handleCustomizedAddToCart}
            />

            {/* Floating Bottom Cart Bar (if items in cart) */}
            {cartCount > 0 && !isCartOpen && (
                <div className="fixed bottom-4 left-4 right-4 z-40 max-w-xl mx-auto animate-in slide-in-from-bottom-6 pb-safe">
                    <button
                        onClick={() => setIsCartOpen(true)}
                        className="w-full bg-gradient-to-r from-terracotta-600 via-terracotta-700 to-espresso-950 text-white p-4 rounded-2xl shadow-xl shadow-terracotta-600/30 flex items-center justify-between border border-terracotta-500/30 transform active:scale-98 transition-all"
                    >
                        <div className="flex items-center gap-3 text-left">
                            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white">
                                <ShoppingBag className="w-5 h-5" />
                            </div>
                            <div>
                                <span className="text-xs font-mono font-bold text-saffron-300">
                                    {cartCount} {cartCount === 1 ? "Dish" : "Dishes"} &bull; Free Home Delivery
                                </span>
                                <div className="text-base font-serif font-black">
                                    Total: {formatRupees(totalPaise)}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-xs bg-white text-espresso-950 px-4 py-2 rounded-xl shadow-xs">
                            <span>Review & Order</span>
                            <ArrowRight className="w-4 h-4" />
                        </div>
                    </button>
                </div>
            )}

            {/* Cart Drawer / Slide-over */}
            {isCartOpen && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
                    <div
                        className="w-full max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-terracotta-100 animate-in slide-in-from-bottom-6 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Drawer Header */}
                        <div className="p-4 sm:p-5 border-b border-terracotta-100 flex items-center justify-between bg-cream-50/50">
                            <div>
                                <h2 className="text-lg font-serif font-black text-espresso-950 flex items-center gap-2">
                                    <Bike className="w-5 h-5 text-terracotta-600" />
                                    Free Kadiri Home Delivery Checkout
                                </h2>
                                <p className="text-xs text-espresso-500 font-mono">
                                    {currentBranchInfo.name} &bull; 0 Delivery Charges
                                </p>
                            </div>
                            <button
                                onClick={() => setIsCartOpen(false)}
                                className="p-2 rounded-full text-espresso-500 hover:bg-terracotta-100 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Scrollable Cart Content & Checkout Form */}
                        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
                            {/* 1. Cart Items List */}
                            <div>
                                <h3 className="text-xs font-black uppercase tracking-wider text-espresso-500 mb-3 flex items-center justify-between">
                                    <span>Selected Dishes ({cartCount})</span>
                                    <button
                                        onClick={() => setCart([])}
                                        className="text-[11px] text-terracotta-600 hover:underline font-bold"
                                    >
                                        Clear Cart
                                    </button>
                                </h3>
                                <div className="space-y-2.5">
                                    {cart.map((ci) => (
                                        <div
                                            key={ci.cartKey}
                                            className="flex items-start justify-between gap-3 p-3 rounded-xl bg-cream-50/40 border border-terracotta-100/60"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <VegBadge isVeg={ci.item.is_veg} />
                                                    <span className="text-xs font-bold text-espresso-900 leading-tight">
                                                        {ci.item.name}
                                                    </span>
                                                </div>
                                                {ci.variant && (
                                                    <div className="text-[11px] font-bold text-saffron-800 bg-saffron-100/80 px-1.5 py-0.2 rounded-md inline-block mt-1">
                                                        Portion: {ci.variant.name}
                                                    </div>
                                                )}
                                                {ci.addons.length > 0 && (
                                                    <div className="text-[10px] text-espresso-600 mt-1">
                                                        + {ci.addons.map((a) => a.name).join(", ")}
                                                    </div>
                                                )}
                                                {ci.notes && (
                                                    <div className="text-[10px] text-terracotta-700 italic mt-0.5">
                                                        Note: &ldquo;{ci.notes}&rdquo;
                                                    </div>
                                                )}
                                                <div className="text-xs font-mono font-bold text-espresso-700 mt-1">
                                                    {formatRupees(ci.unitPricePaise * ci.qty)}
                                                </div>
                                            </div>

                                            {/* Quantity Stepper */}
                                            <div className="flex items-center gap-2 bg-white border border-terracotta-200 rounded-lg p-1 shrink-0">
                                                <button
                                                    onClick={() => handleUpdateCartQty(ci.cartKey, -1)}
                                                    className="w-6 h-6 rounded flex items-center justify-center text-espresso-700 hover:bg-terracotta-100"
                                                >
                                                    <Minus className="w-3 h-3" />
                                                </button>
                                                <span className="w-4 text-center text-xs font-bold font-mono">
                                                    {ci.qty}
                                                </span>
                                                <button
                                                    onClick={() => handleUpdateCartQty(ci.cartKey, 1)}
                                                    className="w-6 h-6 rounded flex items-center justify-center text-espresso-700 hover:bg-terracotta-100"
                                                >
                                                    <Plus className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* 2. Promo Code / Coupon Section */}
                            <div className="bg-gradient-to-r from-amber-50/70 via-orange-50/50 to-amber-50/70 rounded-2xl p-4 border border-amber-200/80 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                                        <Tag className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Apply Promo Code</span>
                                    </h4>
                                    {appliedCoupon && (
                                        <button
                                            type="button"
                                            onClick={handleRemoveCoupon}
                                            className="text-[11px] font-bold text-red-600 hover:text-red-700 flex items-center gap-0.5 cursor-pointer"
                                        >
                                            <X className="w-3 h-3" />
                                            <span>Remove</span>
                                        </button>
                                    )}
                                </div>

                                {appliedCoupon ? (
                                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 shadow-2xs">
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                            <div>
                                                <span className="text-xs font-black font-mono tracking-wide">{appliedCoupon.code}</span>
                                                <span className="text-[11px] text-emerald-700 block">{appliedCoupon.message}</span>
                                            </div>
                                        </div>
                                        <span className="text-xs font-black font-mono text-emerald-700">
                                            -{formatRupees(appliedCoupon.discount_paise)}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={couponCodeInput}
                                                onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        handleApplyCoupon();
                                                    }
                                                }}
                                                placeholder="Enter coupon (e.g. WELCOME50)"
                                                className="flex-1 px-3 py-2 text-xs font-mono font-bold uppercase rounded-xl border border-amber-300 bg-white text-espresso-950 placeholder:text-espresso-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs"
                                            />
                                            <button
                                                type="button"
                                                disabled={!couponCodeInput.trim() || isValidatingCoupon}
                                                onClick={() => handleApplyCoupon()}
                                                className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs font-black tracking-wider transition disabled:opacity-50 cursor-pointer shadow-xs"
                                            >
                                                {isValidatingCoupon ? "VALIDATING..." : "APPLY"}
                                            </button>
                                        </div>

                                        {/* Quick 1-tap Promo Chips */}
                                        {availablePromos.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                                            {availablePromos.map((promo) => {
                                                const isEligible = subtotalPaise >= promo.min_order_paise;
                                                return (
                                                    <button
                                                        key={promo.code}
                                                        type="button"
                                                        onClick={() => {
                                                            setCouponCodeInput(promo.code);
                                                            handleApplyCoupon(promo.code);
                                                        }}
                                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 cursor-pointer ${
                                                            isEligible
                                                                ? "bg-white hover:bg-amber-100 text-amber-950 border-amber-300 shadow-2xs"
                                                                : "bg-cream-100/70 text-espresso-400 border-cream-200"
                                                        }`}
                                                    >
                                                        <Percent className="w-2.5 h-2.5 text-amber-600" />
                                                        <span className="font-mono font-black">{promo.code}</span>
                                                        <span className="opacity-75">({promoLabel(promo)})</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* 3. Customer Delivery Address Form */}
                            <form id="delivery-form" onSubmit={handlePlaceDeliveryOrder} className="space-y-4">
                                <h3 className="text-xs font-black uppercase tracking-wider text-espresso-500">
                                    Kadiri Delivery Information
                                </h3>

                                {/* Customer Session Status / Mandatory Login Banner */}
                                {isCustomerLoggedIn && customer ? (
                                    <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                                <UserCheck className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-xs font-bold text-emerald-950">{customer.name || "Surya Diner"}</span>
                                                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">
                                                        Active Session
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-emerald-700 font-mono">+91 {customer.phone}</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                logoutCustomer();
                                                toast.info("Logged out from Surya customer session");
                                            }}
                                            className="text-[11px] font-bold text-espresso-600 hover:text-espresso-950 hover:bg-white/80 px-2.5 py-1 rounded-lg border border-espresso-200 transition flex items-center gap-1"
                                            title="Switch customer account"
                                        >
                                            <LogOut className="w-3 h-3" />
                                            <span>Switch</span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-3 text-xs space-y-2">
                                        <div className="flex items-start gap-2.5">
                                            <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                                                <ShieldCheck className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-amber-950 text-xs">Customer Login Required</p>
                                                <p className="text-[11px] text-amber-800 leading-snug">
                                                    Sign in with your 10-digit mobile number & password to place orders and track delivery live.
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShowAuthModal(true)}
                                            className="w-full py-2 bg-gradient-to-r from-terracotta-600 to-espresso-900 text-white font-bold text-xs rounded-xl shadow-xs hover:opacity-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <LogIn className="w-3.5 h-3.5" />
                                            <span>Sign In / Create Account (No OTP Needed)</span>
                                        </button>
                                    </div>
                                )}

                                {/* Saved Kadiri Addresses (if logged in and has addresses) */}
                                {isCustomerLoggedIn && customer?.addresses && customer.addresses.length > 0 && (
                                    <div className="space-y-1.5">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-espresso-500 flex items-center gap-1">
                                            <Bookmark className="w-3 h-3 text-terracotta-600" />
                                            1-Tap Saved Locations
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {customer.addresses.map((addr) => (
                                                <button
                                                    key={addr.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setDeliveryAddress(addr.address_line);
                                                        if (addr.landmark) setLandmark(addr.landmark);
                                                        toast.success(`Selected "${addr.label}" address`);
                                                    }}
                                                    className="text-xs px-2.5 py-1 rounded-lg bg-cream-100/80 hover:bg-terracotta-100 hover:text-terracotta-900 text-espresso-800 border border-cream-200 transition font-medium flex items-center gap-1"
                                                >
                                                    <MapPin className="w-3 h-3 text-terracotta-600" />
                                                    <span className="font-bold">{addr.label}:</span>
                                                    <span className="truncate max-w-[150px]">{addr.address_line}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-espresso-800 mb-1">
                                            Your Full Name *
                                        </label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-espresso-400" />
                                            <input
                                                type="text"
                                                required
                                                value={customerName}
                                                onChange={(e) => setCustomerName(e.target.value)}
                                                placeholder="e.g. Rahul / Sameer"
                                                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 placeholder:text-espresso-400"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-espresso-800 mb-1">
                                            Phone Number * (10 Digits)
                                        </label>
                                        <div className="relative">
                                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-espresso-400" />
                                            <input
                                                type="tel"
                                                required
                                                maxLength={10}
                                                value={customerPhone}
                                                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                                                placeholder="10-digit mobile number"
                                                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 placeholder:text-espresso-400 font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="block text-xs font-bold text-espresso-800">
                                            House No, Street & Area in Kadiri *
                                        </label>
                                        <span className="text-[10px] text-terracotta-600 font-semibold">Kadiri Town Limits</span>
                                    </div>
                                    <div className="relative">
                                        <MapPin className="absolute left-3 top-3 w-3.5 h-3.5 text-espresso-400" />
                                        <textarea
                                            required
                                            rows={2}
                                            value={deliveryAddress}
                                            onChange={(e) => setDeliveryAddress(e.target.value)}
                                            placeholder="e.g. Flat 302, Green Valley Apts, Near Clock Tower, Kadiri"
                                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 placeholder:text-espresso-400"
                                        />
                                    </div>
                                    {/* Quick Kadiri Area Tags */}
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                        <span className="text-[10px] text-espresso-400 font-medium">Quick Areas:</span>
                                        {["Bypass Road", "Opp. RTC Bus Stand", "Clock Tower", "Police Quarters", "Kummaravandla Palli", "Dhandubatu Street"].map((area) => (
                                            <button
                                                key={area}
                                                type="button"
                                                onClick={() => {
                                                    setDeliveryAddress((prev) => {
                                                        const clean = prev.trim();
                                                        if (!clean) return `${area}, Kadiri`;
                                                        if (clean.includes(area)) return clean;
                                                        return `${clean}, ${area}`;
                                                    });
                                                }}
                                                className="text-[10px] px-2 py-0.5 rounded-md bg-cream-100 hover:bg-terracotta-100 text-espresso-700 border border-cream-200 cursor-pointer transition"
                                            >
                                                + {area}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-espresso-800 mb-1">
                                            Landmark (Optional)
                                        </label>
                                        <input
                                            type="text"
                                            value={landmark}
                                            onChange={(e) => setLandmark(e.target.value)}
                                            placeholder="Near More Supermarket"
                                            className="w-full px-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 placeholder:text-espresso-400"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-espresso-800 mb-1">
                                            Payment Method
                                        </label>
                                        <select
                                            value={paymentMethod}
                                            onChange={(e) => setPaymentMethod(e.target.value as "cod" | "upi")}
                                            className="w-full px-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 font-bold"
                                        >
                                            <option value="cod">Cash on Delivery (COD)</option>
                                            <option value="upi">UPI QR on Delivery / Online</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-espresso-800 mb-1">
                                        Cooking / Delivery Instructions (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={cookingNotes}
                                        onChange={(e) => setCookingNotes(e.target.value)}
                                        placeholder="e.g. Extra spicy, keep salan separate, call before arriving"
                                        className="w-full px-3 py-2 text-xs rounded-xl border border-terracotta-200 focus:ring-2 focus:ring-terracotta-500 bg-cream-50/20 text-espresso-900 placeholder:text-espresso-400"
                                    />
                                </div>
                            </form>

                            {/* 4. Bill Summary */}
                            <div className="bg-cream-50/70 rounded-2xl p-4 border border-terracotta-100 space-y-2 text-xs">
                                <div className="flex justify-between text-espresso-600">
                                    <span>Item Subtotal</span>
                                    <span className="font-mono">{formatRupees(subtotalPaise)}</span>
                                </div>
                                {appliedCoupon && appliedCoupon.discount_paise > 0 && (
                                    <div className="flex justify-between text-emerald-700 font-bold">
                                        <span className="flex items-center gap-1">
                                            <Tag className="w-3 h-3" />
                                            <span>Coupon ({appliedCoupon.code})</span>
                                        </span>
                                        <span className="font-mono">-{formatRupees(appliedCoupon.discount_paise)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-espresso-600">
                                    <span>GST (5%)</span>
                                    <span className="font-mono">{formatRupees(taxPaise)}</span>
                                </div>
                                <div className="flex justify-between text-emerald-700 font-bold">
                                    <span>Kadiri Delivery Fee</span>
                                    <span className="uppercase tracking-wider">FREE (₹0)</span>
                                </div>
                                <div className="pt-2 border-t border-terracotta-200/60 flex justify-between text-sm font-black text-espresso-950 font-serif">
                                    <span>Total Payable</span>
                                    <span className="font-mono text-terracotta-700">{formatRupees(totalPaise)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Drawer Footer / Submit Button */}
                        <div className="p-4 sm:p-5 border-t border-terracotta-100 bg-white/95 backdrop-blur-md pb-safe shrink-0">
                            <Button
                                form="delivery-form"
                                type="submit"
                                variant="primary"
                                size="lg"
                                isLoading={isPlacingOrder}
                                className="w-full py-3.5 text-sm font-bold shadow-lg shadow-terracotta-600/30 flex items-center justify-between"
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <span>"Confirm & Order Free Delivery"</span>
                                    <Bike className="w-4 h-4" />
                                </span>
                                <span className="font-mono font-black">{formatRupees(totalPaise)}</span>
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Dynamic UPI Payment Modal */}
            {showUpiModal && pendingUpiOrder && (
                <UpiPaymentModal
                    isOpen={showUpiModal}
                    onClose={() => setShowUpiModal(false)}
                    orderId={pendingUpiOrder.id}
                    orderNumber={pendingUpiOrder.order_number}
                    totalPaise={pendingUpiOrder.total_paise}
                    customerPhone={customerPhone}
                    onPaymentSuccess={(updated) => {
                        setActiveOrder((prev: any) =>
                            prev ? { ...prev, payment_status: "paid" } : prev
                        );
                    }}
                    onSwitchToCash={() => {
                        setShowUpiModal(false);
                        setActiveOrder((prev: any) =>
                            prev ? { ...prev, payment_method: "cash" } : prev
                        );
                        toast.info("Switched to Cash on Delivery (COD)");
                    }}
                />
            )}
        </div>
    );
}

export default function DeliveryOrderPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen flex items-center justify-center bg-cream-50">
                    <div className="text-center space-y-3">
                        <div className="w-12 h-12 border-4 border-terracotta-600 border-t-transparent rounded-full animate-spin mx-auto" />
                        <p className="text-xs font-bold text-espresso-700">Loading Surya Online Delivery...</p>
                    </div>
                </div>
            }
        >
            <DeliveryOrderContent />
        </Suspense>
    );
}
