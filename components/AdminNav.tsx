"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export default function AdminNav() {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
    window.location.replace("/admin/login");
  }

  return <nav className="admin-nav" aria-label="Administración">
    <Link className={pathname === "/admin" ? "is-active" : ""} href="/admin">Productos</Link>
    <Link className={pathname.startsWith("/admin/orders") ? "is-active" : ""} href="/admin/orders">Pedidos</Link>
    <Link className={pathname.startsWith("/inventory") ? "is-active" : ""} href="/inventory">Inventario</Link>
    <button type="button" onClick={logout} disabled={busy}>{busy ? "Saliendo…" : "Cerrar sesión"}</button>
  </nav>;
}
