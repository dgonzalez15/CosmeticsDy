/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AddToCartButton from "../../../components/AddToCartButton";
import { getProduct } from "../../../lib/productsStore";

const money = (cents: number) =>
  new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);

const isLocalAsset = (value: string) => value.startsWith("/");

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product?.active) return {};
  const description = product.description || `Compra ${product.name} en DyCosmetic.`;
  return {
    title: `${product.name} | DyCosmetic`,
    description,
    openGraph: { title: product.name, description, images: product.image ? [product.image] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product?.active) notFound();

  const imageSrc = product.image?.trim() || "/images/product-serum.svg";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: imageSrc,
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      price: (product.priceCents / 100).toFixed(2),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <main className="section">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <article className="container card product-card product-detail-card">
        <div className="product-media">
          {isLocalAsset(imageSrc) ? (
            <Image suppressHydrationWarning src={imageSrc} alt={product.name} fill sizes="(max-width: 820px) 100vw, 520px" className="product-image" priority />
          ) : (
            <img suppressHydrationWarning src={imageSrc} alt={product.name} className="product-image" />
          )}
        </div>
        <div className="product-copy product-detail-copy">
          <p className="product-tag">{product.category || "Colección DyCosmetic"}</p>
          <h1>{product.name}</h1>
          <p className="product-price product-detail-price">{money(product.priceCents)}</p>
          <p className="product-description">{product.description || "Producto seleccionado para tu rutina de cuidado personal."}</p>
          <p className={product.stock > 0 ? "stock-indicator" : "stock-indicator out-of-stock"}>
            {product.stock > 0 ? `${product.stock} unidades disponibles` : "Temporalmente agotado"}
          </p>
          <div className="product-detail-actions">
            <AddToCartButton productId={product.id} disabled={product.stock < 1} />
            <Link className="btn btn-ghost" href="/catalog">Volver al catálogo</Link>
          </div>
          <div className="purchase-note">
            <strong>Compra segura</strong>
            <span>El envío se confirma antes de solicitar la transferencia.</span>
          </div>
        </div>
      </article>
    </main>
  );
}
