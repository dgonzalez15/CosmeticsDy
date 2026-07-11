import type { Metadata } from "next";
import CatalogExplorer from "../../components/CatalogExplorer";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import { readProducts } from "../../lib/productsStore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Catálogo DyCosmetic | Cosmética premium", description: "Explora el catálogo DyCosmetic: sueros, cremas y kits seleccionados para tu rutina." };

export default async function CatalogPage() {
  const products = await readProducts();
  return <><Navbar /><main className="section"><div className="container section-header"><p className="eyebrow">Catálogo</p><h1>Encuentra tu próximo favorito</h1><p className="muted">Busca, compara y agrega productos a tu carrito. El envío se cotiza antes del pago.</p></div>{products.length ? <CatalogExplorer products={products} /> : <section className="container card catalog-empty"><h2>El catálogo se está preparando</h2><p className="muted">Vuelve pronto para descubrir nuestros productos.</p></section>}</main><Footer /></>;
}
