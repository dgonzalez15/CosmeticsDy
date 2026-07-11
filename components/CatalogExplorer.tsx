/* eslint-disable @next/next/no-img-element */
"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Product } from "../lib/productsStore";
import AddToCartButton from "./AddToCartButton";

const money = (price?: number) => typeof price === "number" ? new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(price) : "Consultar precio";
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function ProductMedia({ product }: { product: Product }) {
  const src = product.image?.trim() || "/images/product-serum.svg";
  return <Link href={`/product/${product.slug}`} className="product-media" aria-label={`Ver ${product.name}`}>
    {src.startsWith("/") ? <Image suppressHydrationWarning src={src} alt={product.name} fill sizes="(max-width: 768px) 100vw, (max-width: 1200px) 45vw, 320px" className="product-image" /> : <img suppressHydrationWarning src={src} alt={product.name} className="product-image" loading="lazy" />}
    {product.stock < 1 ? <span className="stock-overlay">Agotado</span> : product.stock <= 3 ? <span className="stock-overlay stock-low">Últimas unidades</span> : null}
  </Link>;
}

export default function CatalogExplorer({ products }: { products: Product[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [availability, setAvailability] = useState("ALL");
  const [sort, setSort] = useState("name-asc");
  const categories = useMemo(() => [...new Set(products.map((product) => product.category).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "es")), [products]);
  const visible = useMemo(() => {
    const term = normalize(query.trim());
    return products.filter((product) => (!term || normalize(`${product.name} ${product.description || ""} ${product.category || ""}`).includes(term)) && (category === "ALL" || product.category === category) && (availability === "ALL" || (availability === "AVAILABLE" ? product.stock > 0 : product.stock < 1))).sort((a, b) => sort === "price-asc" ? a.priceCents - b.priceCents : sort === "price-desc" ? b.priceCents - a.priceCents : sort === "name-desc" ? b.name.localeCompare(a.name, "es") : a.name.localeCompare(b.name, "es"));
  }, [products, query, category, availability, sort]);
  const hasFilters = Boolean(query || category !== "ALL" || availability !== "ALL");

  return <>
    <section className="container card catalog-toolbar" aria-label="Filtros del catálogo">
      <label className="catalog-search"><span className="sr-only">Buscar productos</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar productos…" /><span aria-hidden="true">⌕</span></label>
      <label><span>Categoría</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="ALL">Todas</option>{categories.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
      <label><span>Disponibilidad</span><select value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="ALL">Todos</option><option value="AVAILABLE">Disponibles</option><option value="OUT">Agotados</option></select></label>
      <label><span>Ordenar</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="name-asc">Nombre A–Z</option><option value="name-desc">Nombre Z–A</option><option value="price-asc">Menor precio</option><option value="price-desc">Mayor precio</option></select></label>
    </section>
    <div className="container catalog-results-heading"><p><strong>{visible.length}</strong> {visible.length === 1 ? "producto" : "productos"}</p>{hasFilters ? <button className="text-button" onClick={() => { setQuery(""); setCategory("ALL"); setAvailability("ALL"); }}>Limpiar filtros</button> : null}</div>
    {visible.length === 0 ? <section className="container card catalog-empty"><div className="empty-icon" aria-hidden="true">⌕</div><h2>No encontramos productos</h2><p className="muted">Cambia los filtros o prueba otra búsqueda.</p>{hasFilters ? <button className="btn btn-primary" onClick={() => { setQuery(""); setCategory("ALL"); setAvailability("ALL"); }}>Ver todo el catálogo</button> : null}</section> : <div className="container product-grid">{visible.map((product) => <article key={product.id} className="card product-card"><ProductMedia product={product} /><div className="product-copy"><p className="product-tag">{product.category || "Colección premium"}</p><h3><Link href={`/product/${product.slug}`}>{product.name}</Link></h3><p className="product-price">{money(product.price)}</p>{product.description ? <p className="muted product-card-description">{product.description}</p> : null}<p className={product.stock > 0 ? "catalog-stock" : "catalog-stock out-of-stock"}>{product.stock > 0 ? `${product.stock} disponibles` : "Sin stock"}</p><div className="product-card-actions"><AddToCartButton productId={product.id} disabled={product.stock < 1} /><Link className="btn btn-ghost" href={`/product/${product.slug}`}>Ver detalles</Link></div></div></article>)}</div>}
  </>;
}
