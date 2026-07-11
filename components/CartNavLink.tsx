"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function CartNavLink() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const load = () => fetch("/api/cart").then((response) => response.ok ? response.json() : null).then((cart) => setCount(cart?.count || 0)).catch(() => undefined);
    load();
    window.addEventListener("cart-updated", load);
    return () => window.removeEventListener("cart-updated", load);
  }, []);

  return <Link className="cart-nav-link" href="/cart" aria-label={`Carrito, ${count} productos`}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L21 8H7.1M10 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm9 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <span>Carrito</span>{count > 0 ? <strong>{count}</strong> : null}
  </Link>;
}
