import type { MetadataRoute } from "next";
import { readProducts } from "../lib/productsStore";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { const base = process.env.NEXT_PUBLIC_SITE_URL || "https://dycosmetic.com"; const products = await readProducts(); return [{ url: base, changeFrequency: "weekly", priority: 1 }, { url: `${base}/catalog`, changeFrequency: "daily", priority: 0.9 }, ...products.map((product) => ({ url: `${base}/product/${product.slug}`, lastModified: new Date(), changeFrequency: "weekly" as const, priority: 0.7 }))]; }
