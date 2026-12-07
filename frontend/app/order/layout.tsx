import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Best Food & Biryani Menu in Kadiri | Surya Family Restaurant Prices",
  description:
    "Explore the official menu & prices at Surya Family Restaurant — the best restaurant in Kadiri. Hyderabadi Chicken Dum Biryani, Chitti Muthyalu Biryani, Tandoori, Punjabi Curries, Butter Naan & Veg Specials.",
  keywords: [
    "best food in kadiri",
    "best biryani in kadiri",
    "surya restaurant menu",
    "surya family restaurant kadiri menu",
    "సూర్య ఫ్యామిలీ రెస్టారెంట్ మెనూ",
    "biryani kadiri prices",
    "punjabi chicken curry kadiri",
    "butter naan kadiri",
    "tandoori chicken kadiri",
    "surya restaurant online order",
  ],
  alternates: {
    canonical: "/order",
  },
  openGraph: {
    title: "Best Food & Biryani Menu in Kadiri — Surya Family Restaurant",
    description: "Scan table QR or order online: Hyderabadi Biryani, Chitti Muthyalu Biryani, Punjabi Curries & Tandoor.",
    images: ["/logo.png"],
  },
};

export default function OrderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
