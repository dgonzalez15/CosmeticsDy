/* eslint-disable @next/next/no-img-element */
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";

type CartItem = { id: string; slug: string; name: string; image: string; priceCents: number; quantity: number; available: number };
type Cart = { items: CartItem[]; subtotalCents: number; count: number };
const money = (cents: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);

function ProductImage({ item }: { item: CartItem }) {
  const src = item.image?.trim() || "/images/product-serum.svg";
  return src.startsWith("/")
    ? <Image src={src} alt="" width={112} height={112} className="cart-item-image" />
    : <img src={src} alt="" width="112" height="112" className="cart-item-image" loading="lazy" />;
}

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = async () => { const response = await fetch("/api/cart"); setCart(await response.json()); };
  useEffect(() => {
    let active = true;
    fetch("/api/cart").then((response) => response.json()).then((data) => { if (active) setCart(data); });
    return () => { active = false; };
  }, []);

  async function update(productId: string, quantity: number) {
    setUpdating(productId); setError("");
    const response = quantity < 1
      ? await fetch(`/api/cart?productId=${encodeURIComponent(productId)}`, { method: "DELETE" })
      : await fetch("/api/cart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, quantity }) });
    if (!response.ok) { const data = await response.json(); setError(data.error || "No se pudo actualizar el carrito"); }
    await load(); setUpdating(null); window.dispatchEvent(new Event("cart-updated"));
  }

  return <><Navbar /><main className="section cart-page"><div className="container section-header"><p className="eyebrow">Tu compra</p><h1>Carrito</h1><p className="muted">Revisa tus productos antes de solicitar el envío.</p></div>
    {!cart ? <section className="container card cart-empty"><p>Cargando carrito…</p></section> : cart.items.length === 0 ? <section className="container card cart-empty"><div className="empty-icon" aria-hidden="true">♡</div><h2>Tu carrito está vacío</h2><p className="muted">Descubre productos para completar tu rutina.</p><Link className="btn btn-primary" href="/catalog">Explorar catálogo</Link></section> : (
      <div className="container cart-layout" aria-live="polite">
        <section className="card cart-items">
          {error ? <p className="admin-error" role="alert">{error}</p> : null}
          {cart.items.map((item) => <article className="cart-item" key={item.id}>
            <Link href={`/product/${item.slug}`} className="cart-item-media"><ProductImage item={item} /></Link>
            <div className="cart-item-copy"><Link href={`/product/${item.slug}`}><h2>{item.name}</h2></Link><p className="muted">{money(item.priceCents)} por unidad</p><button className="text-button" onClick={() => update(item.id, 0)} disabled={updating === item.id}>Eliminar</button></div>
            <div className="cart-item-controls"><div className="quantity-control"><button onClick={() => update(item.id, item.quantity - 1)} disabled={updating === item.id} aria-label={`Reducir ${item.name}`}>−</button><strong aria-label={`Cantidad: ${item.quantity}`}>{item.quantity}</strong><button onClick={() => update(item.id, item.quantity + 1)} disabled={updating === item.id || item.quantity >= item.available} aria-label={`Aumentar ${item.name}`}>+</button></div><strong className="cart-line-total">{money(item.priceCents * item.quantity)}</strong></div>
          </article>)}
        </section>
        <aside className="card cart-summary"><p className="eyebrow">Resumen</p><div><span>{cart.count} {cart.count === 1 ? "producto" : "productos"}</span><strong>{money(cart.subtotalCents)}</strong></div><div><span>Envío</span><span className="muted">Por cotizar</span></div><hr /><div className="cart-summary-total"><span>Subtotal</span><strong>{money(cart.subtotalCents)}</strong></div><p className="muted cart-summary-note">El administrador confirmará el costo de envío antes de solicitar la transferencia.</p><Link className="btn btn-primary" href="/checkout">Continuar con el pedido</Link><Link className="btn btn-ghost" href="/catalog">Seguir comprando</Link></aside>
      </div>
    )}
  </main><Footer /></>;
}
