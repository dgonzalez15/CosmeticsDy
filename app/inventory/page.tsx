"use client";

import { useEffect, useMemo, useState } from "react";
import AdminNav from "../../components/AdminNav";

type Product = { id: string; name: string; category?: string; onHand: number; reserved: number; stock: number; active: boolean };
const csrf = () => decodeURIComponent(document.cookie.split("; ").find((item) => item.startsWith("dy_csrf="))?.split("=").slice(1).join("=") || "");

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = async () => { const response = await fetch("/api/products?includeInactive=true", { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "No se pudo cargar el inventario"); setProducts(data); setDrafts(Object.fromEntries(data.map((product: Product) => [product.id, String(product.onHand)]))); };
  useEffect(() => {
    let active = true;
    fetch("/api/products?includeInactive=true", { cache: "no-store" }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo cargar el inventario");
      if (active) { setProducts(data); setDrafts(Object.fromEntries(data.map((product: Product) => [product.id, String(product.onHand)]))); }
    }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, []);
  const totals = useMemo(() => products.reduce((result, product) => ({ onHand: result.onHand + product.onHand, reserved: result.reserved + product.reserved, available: result.available + product.stock, low: result.low + (product.stock <= 3 ? 1 : 0) }), { onHand: 0, reserved: 0, available: 0, low: 0 }), [products]);

  async function save(product: Product) {
    const stock = Number(drafts[product.id]);
    if (!Number.isInteger(stock) || stock < product.reserved) { setError(`La existencia de ${product.name} debe ser un entero mayor o igual a ${product.reserved}.`); return; }
    setBusy(product.id); setError("");
    const response = await fetch(`/api/products/${product.id}`, { method: "PUT", headers: { "content-type": "application/json", "x-csrf-token": csrf() }, body: JSON.stringify({ stock }) });
    const data = await response.json(); setBusy(null);
    if (!response.ok) { setError(data.error || "No se pudo ajustar el inventario"); return; }
    await load();
  }

  return <main className="section admin-orders-page"><div className="container"><AdminNav /></div>
    <div className="container admin-page-heading"><div><p className="eyebrow">Control de existencias</p><h1>Inventario</h1><p className="muted">Ajusta la existencia física sin afectar unidades reservadas por pedidos.</p></div><button className="btn btn-ghost" onClick={() => load().catch((reason: Error) => setError(reason.message))}>Actualizar</button></div>
    <section className="container admin-metrics" aria-label="Resumen de inventario"><article className="card"><span>Existencia física</span><strong>{totals.onHand}</strong></article><article className="card"><span>Reservadas</span><strong>{totals.reserved}</strong></article><article className="card"><span>Disponibles</span><strong>{totals.available}</strong></article><article className="card"><span>Stock bajo</span><strong>{totals.low}</strong></article></section>
    <section className="container card admin-orders-panel">{error ? <p className="admin-error" role="alert">{error}</p> : null}<div className="admin-order-list">{products.map((product) => <article className="admin-order-card" key={product.id}><header><div><span className={product.active ? "status-badge status-paid" : "status-badge status-cancelled"}>{product.active ? "Activo" : "Oculto"}</span><h2>{product.name}</h2><p className="muted">{product.category || "Sin categoría"}</p></div><strong className="admin-order-total">{product.stock} disponibles</strong></header><div className="admin-order-grid"><div><h3>Existencia</h3><p>{product.onHand} unidades</p></div><div><h3>Reservadas</h3><p>{product.reserved} unidades</p></div><div><label className="field"><span>Nueva existencia física</span><input type="number" min={product.reserved} step={1} value={drafts[product.id] ?? product.onHand} onChange={(event) => setDrafts((old) => ({ ...old, [product.id]: event.target.value }))} /></label></div></div><footer><button className="btn btn-primary" disabled={busy !== null || Number(drafts[product.id]) === product.onHand} onClick={() => save(product)}>{busy === product.id ? "Guardando…" : "Guardar ajuste"}</button></footer></article>)}</div></section>
  </main>;
}
