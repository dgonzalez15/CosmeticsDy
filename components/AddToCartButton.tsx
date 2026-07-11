"use client";
import { useState } from "react";

export default function AddToCartButton({ productId, disabled = false }: { productId: string; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  async function add() {
    setState("busy");
    const response = await fetch("/api/cart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, quantity: 1 }) });
    setState(response.ok ? "done" : "error");
    if (response.ok) window.dispatchEvent(new Event("cart-updated"));
  }
  return <button className="btn btn-primary" onClick={add} disabled={disabled || state === "busy"} aria-live="polite">{disabled ? "Sin stock" : state === "busy" ? "Agregando…" : state === "done" ? "Agregado ✓" : state === "error" ? "Reintentar" : "Agregar al carrito"}</button>;
}
