import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
    const rawSite = process.env.NEXT_PUBLIC_SITE_URL;
    const siteUrl =
        rawSite && !rawSite.includes("vercel.app")
            ? rawSite
            : "https://www.suryafamilyrestaurant.com";

    return {
        rules: [
            {
                userAgent: "*",
                allow: ["/", "/order", "/delivery", "/book-table"],
                disallow: [
                    "/admin",
                    "/admin/*",
                    "/captain",
                    "/api/*",
                ],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
