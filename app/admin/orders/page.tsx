"use client";

import { useEffect, useMemo, useState } from "react";
import AdminNav from "../../../components/AdminNav";

type Order = {
  id: string; number: string; status: string; customerName: string; customerEmail: string; customerPhone: string;
  subtotalCents: number; shippingCents: number | null; totalCents: number | null; createdAt: string; notes?: string | null;
  address?: { province: string; city: string; line1: string; line2?: string | null; reference?: string | null } | null;
  items: Array<{ productName: string; quantity: number; unitPriceCents: number }>;
  payments: Array<{ id: string; method: string; status: string; receipt?: { id: string; originalName: string; mimeType: string; size: number; uploadedAt: string; reviewedAt: string | null; reviewNote: string | null } | null }>;
};

const csrf = () => decodeURIComponent(document.cookie.split("; ").find((item) => item.startsWith("dy_csrf="))?.split("=").slice(1).join("=") || "");
const money = (cents: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);
const labels: Record<string, string> = { PENDING_QUOTE: "Por cotizar", AWAITING_PAYMENT: "Esperando transferencia", PAID: "Pagado", PROCESSING: "Preparando", SHIPPED: "Enviado", COMPLETED: "Entregado", CANCELLED: "Cancelado", EXPIRED: "Vencido" };
const nextAction: Record<string, { status: string; label: string }> = {
  PAID: { status: "PROCESSING", label: "Preparar pedido" },
  PROCESSING: { status: "SHIPPED", label: "Marcar como enviado" },
  SHIPPED: { status: "COMPLETED", label: "Marcar como entregado" },
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [shipping, setShipping] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => fetch("/api/admin/orders", { cache: "no-store" }).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudieron cargar los pedidos");
    setOrders(data); setError("");
  }).catch((reason: Error) => setError(reason.message)).finally(() => setLoading(false));

  useEffect(() => { void load(); }, []);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) => (filter === "ALL" || order.status === filter) && (!term || [order.number, order.customerName, order.customerEmail, order.customerPhone].some((value) => value.toLowerCase().includes(term))));
  }, [orders, filter, search]);

  const pendingQuotes = orders.filter((order) => order.status === "PENDING_QUOTE").length;
  const pendingPayments = orders.filter((order) => order.status === "AWAITING_PAYMENT").length;
  const activeShipments = orders.filter((order) => ["PAID", "PROCESSING", "SHIPPED"].includes(order.status)).length;
  const completedSales = orders.filter((order) => ["PAID", "PROCESSING", "SHIPPED", "COMPLETED"].includes(order.status)).reduce((sum, order) => sum + (order.totalCents || 0), 0);

  async function mutate(url: string, body?: object) {
    setBusy(url); setError("");
    const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf() }, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json(); setBusy(null);
    if (!response.ok) { setError(data.error || "No se pudo realizar la acción"); return; }
    await load();
  }

  async function quote(id: string) {
    const value = Number(shipping[id]);
    if (!Number.isFinite(value) || value < 0) { setError("Ingresa un valor de envío válido"); return; }
    await mutate(`/api/admin/orders/${id}/quote`, { amountCents: Math.round(value * 100), expiresInHours: 48 });
  }

  async function reject(paymentId: string) {
    const note = window.prompt("Indica por qué se rechaza el comprobante:");
    if (!note) return;
    await mutate(`/api/admin/payments/${paymentId}/reject`, { note });
  }

  return <main className="section admin-orders-page"><div className="container"><AdminNav /></div>
    <div className="container admin-page-heading"><div><p className="eyebrow">Centro de operaciones</p><h1>Pedidos</h1><p className="muted">Cotiza envíos, verifica transferencias y actualiza cada entrega.</p></div><button className="btn btn-ghost" onClick={() => load()} disabled={loading}>Actualizar</button></div>

    <section className="container admin-metrics" aria-label="Resumen de pedidos">
      <article className="card"><span>Por cotizar</span><strong>{pendingQuotes}</strong></article>
      <article className="card"><span>Esperando pago</span><strong>{pendingPayments}</strong></article>
      <article className="card"><span>En preparación o envío</span><strong>{activeShipments}</strong></article>
      <article className="card"><span>Ventas confirmadas</span><strong>{money(completedSales)}</strong></article>
    </section>

    <section className="container card admin-orders-panel">
      <div className="admin-order-tools"><label className="field"><span>Buscar</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pedido, cliente, correo o teléfono" /></label><label className="field"><span>Estado</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">Todos</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      {loading ? <p>Cargando pedidos…</p> : visible.length === 0 ? <div className="admin-empty"><h2>No encontramos pedidos</h2><p className="muted">Prueba otro filtro o espera una nueva solicitud.</p></div> : <div className="admin-order-list">{visible.map((order) => {
        const pendingBank = order.payments.find((payment) => payment.method === "BANK_TRANSFER" && payment.status === "PENDING");
        const action = nextAction[order.status];
        return <article className="admin-order-card" key={order.id}>
          <header><div><span className={`status-badge status-${order.status.toLowerCase()}`}>{labels[order.status] || order.status}</span><h2>{order.number}</h2><p className="muted">{new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short" }).format(new Date(order.createdAt))}</p></div><strong className="admin-order-total">{money(order.totalCents ?? order.subtotalCents)}</strong></header>
          <div className="admin-order-grid"><div><h3>Cliente</h3><p>{order.customerName}</p><a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a><a href={`tel:${order.customerPhone}`}>{order.customerPhone}</a></div><div><h3>Entrega</h3>{order.address ? <address>{order.address.line1}{order.address.line2 ? <><br />{order.address.line2}</> : null}<br />{order.address.city}, {order.address.province}{order.address.reference ? <><br />Ref: {order.address.reference}</> : null}</address> : <p className="muted">Sin dirección</p>}</div><div><h3>Productos</h3>{order.items.map((item, index) => <p key={index}>{item.quantity} × {item.productName} <strong>{money(item.quantity * item.unitPriceCents)}</strong></p>)}</div></div>
          {order.notes ? <p className="admin-order-notes"><strong>Notas:</strong> {order.notes}</p> : null}
          <footer>
            {order.status === "PENDING_QUOTE" ? <div className="quote-controls"><label className="field"><span>Envío USD</span><input type="number" min="0" step="0.01" value={shipping[order.id] || ""} onChange={(event) => setShipping((old) => ({ ...old, [order.id]: event.target.value }))} /></label><button className="btn btn-primary" disabled={busy !== null} onClick={() => quote(order.id)}>Confirmar envío</button></div> : null}
            {pendingBank?.receipt ? <div className="receipt-admin-actions"><a className="btn btn-ghost" href={`/api/admin/payments/${pendingBank.id}/receipt`} target="_blank" rel="noreferrer">Ver comprobante</a><span>{pendingBank.receipt.originalName} · {(pendingBank.receipt.size / 1024).toFixed(0)} KB</span></div> : pendingBank ? <p className="muted receipt-waiting">Esperando comprobante del cliente</p> : null}
            {pendingBank?.receipt ? <button className="btn btn-primary" disabled={busy !== null} onClick={() => mutate(`/api/admin/payments/${pendingBank.id}/approve`)}>Aprobar transferencia</button> : null}
            {pendingBank?.receipt ? <button className="btn btn-danger" disabled={busy !== null} onClick={() => reject(pendingBank.id)}>Rechazar comprobante</button> : null}
            {action ? <button className="btn btn-primary" disabled={busy !== null} onClick={() => mutate(`/api/admin/orders/${order.id}/status`, { status: action.status })}>{action.label}</button> : null}
            {["PENDING_QUOTE", "AWAITING_PAYMENT"].includes(order.status) ? <button className="btn btn-danger" disabled={busy !== null} onClick={() => { if (window.confirm("¿Cancelar este pedido?")) void mutate(`/api/admin/orders/${order.id}/status`, { status: "CANCELLED" }); }}>Cancelar pedido</button> : null}
          </footer>
        </article>;
      })}</div>}
    </section>
  </main>;
}
