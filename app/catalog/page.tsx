import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { readProducts } from "../../lib/productsStore";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Catálogo DyCosmetic | Cosmética premium",
  description:
    "Explora el catálogo DyCosmetic: sueros, cremas y kits con ingredientes de alto rendimiento. Compra por WhatsApp al instante.",
};

const whatsappNumber = "593999999999";

const buildWhatsAppUrl = (productName: string) => {
  const message = `Hola DyCosmetic, quiero comprar ${productName}. ¿Podemos avanzar con el pedido?`;
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
};

export default async function CatalogPage() {
  const products = await readProducts();

  return (
    <>
      <Navbar />
      <main className="section">
        <div className="container section-header">
          <p className="eyebrow">Catálogo</p>
          <h1>Encuentra tu próximo favorito</h1>
          <p className="muted">
            Texturas sensoriales, fórmulas inteligentes y resultados visibles. Compra con un clic vía WhatsApp.
          </p>
        </div>

        <div className="container product-grid">
          {products.length === 0 ? (
            <article className="card product-card">
              <div className="product-copy">
                <h3>Sin productos todavía</h3>
                <p className="muted">Crea productos desde /admin y aparecerán aquí automáticamente.</p>
              </div>
            </article>
          ) : null}

          {products.map((product) => {
            const imageSrc = product.image?.trim() || "/images/product-serum.svg";
            return (
              <article key={product.id} className="card product-card">
                <div className="product-media">
                  <img
                    src={imageSrc}
                    alt={product.name}
                    className="product-image"
                    loading="lazy"
                  />
                </div>
                <div className="product-copy">
                  <h3>{product.name}</h3>
                  <p className="muted">
                    {(product.category || "Sin categoría")}
                    {typeof product.price === "number" ? ` · $${product.price}` : ""}
                  </p>
                  {product.description ? <p className="muted">{product.description}</p> : null}
                  <Link
                    className="btn btn-primary"
                    href={buildWhatsAppUrl(product.name)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Comprar por WhatsApp
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
