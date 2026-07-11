import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { const base = process.env.NEXT_PUBLIC_SITE_URL || "https://dycosmetic.com"; return { rules: [{ userAgent: "*", allow: ["/", "/catalog", "/product/"], disallow: ["/admin", "/api", "/checkout", "/order", "/inventory"] }], sitemap: `${base}/sitemap.xml` }; }
