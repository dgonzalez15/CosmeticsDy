"use client";

import Link from "next/link";
import { use, useEffect, useState, useSyncExternalStore } from "react";

type PaymentView = { id: string; method: string; status: string; receipt?: { id: string; originalName: string; size: number; uploadedAt: string; reviewedAt: string | null; reviewNote: string | null } | null };
type OrderItemView = { id: string; productName: string; unitPriceCents: number; quantity: number };
type OrderView = {
  number: string;
  status: string;
  subtotalCents: number;
  shippingCents: number | null;
  totalCents: number | null;
  items: OrderItemView[];
  payments: PaymentView[];
};

const emptySubscribe = () => () => undefined;
const money = (cents: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);
const labels: Record<string, string> = {
  PENDING_QUOTE: "Cotizando el envío",
  AWAITING_PAYMENT: "Esperando transferencia",
  PAID: "Pago confirmado",
  PROCESSING: "Preparando el pedido",
  SHIPPED: "Pedido enviado",
  COMPLETED: "Pedido entregado",
  CANCELLED: "Pedido cancelado",
  EXPIRED: "Cotización vencida",
};
const steps = ["PENDING_QUOTE", "AWAITING_PAYMENT", "PAID", "PROCESSING", "SHIPPED", "COMPLETED"];

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const token = useSyncExternalStore(emptySubscribe, () => sessionStorage.getItem(`order:${id}`) || "", () => "");
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      const response = await fetch(`/api/orders/${id}`, { cache: "no-store", headers: { "x-order-token": token } });
      const data = await response.json();
      if (!active) return;
      if (!response.ok) setError(data.error || "No se pudo consultar el pedido");
      else { setOrder(data); setError(""); }
    };
    void load();
    const timer = window.setInterval(load, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [id, token]);

  async function requestTransfer() {
    setBusy(true);
    setPaymentMessage("");
    const response = await fetch(`/api/orders/${id}/payments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lookupToken: token, method: "BANK_TRANSFER" }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) { setPaymentMessage(data.error || "No se pudo preparar la transferencia"); return; }
    setPaymentMessage(`${data.instructions}\n\nDespués de transferir, adjunta el comprobante aquí. Verificaremos el pago manualmente.`);
  }

  async function uploadReceipt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bankPayment || !selectedFile) return;
    setUploading(true); setPaymentMessage("");
    const metadata = { originalName: selectedFile.name, mimeType: selectedFile.type, size: selectedFile.size };
    const prepared = await fetch(`/api/orders/${id}/payments/${bankPayment.id}/receipt`, { method: "POST", headers: { "content-type": "application/json", "x-order-token": token }, body: JSON.stringify(metadata) });
    const upload = await prepared.json();
    if (!prepared.ok) { setUploading(false); setPaymentMessage(upload.error || "No se pudo preparar el comprobante"); return; }
    const uploaded = await fetch(upload.uploadUrl, { method: "PUT", headers: { "content-type": selectedFile.type }, body: selectedFile });
    if (!uploaded.ok) { setUploading(false); setPaymentMessage("No se pudo cargar el archivo. Intenta nuevamente."); return; }
    const response = await fetch(`/api/orders/${id}/payments/${bankPayment.id}/receipt`, { method: "PATCH", headers: { "content-type": "application/json", "x-order-token": token }, body: JSON.stringify({ ...metadata, objectKey: upload.objectKey }) });
    const data = await response.json(); setUploading(false);
    if (!response.ok) { setPaymentMessage(data.error || "No se pudo confirmar el comprobante"); return; }
    setSelectedFile(null); setPaymentMessage("Comprobante recibido. Lo revisaremos y actualizaremos el estado de tu pedido.");
    const refreshed = await fetch(`/api/orders/${id}`, { cache: "no-store", headers: { "x-order-token": token } });
    if (refreshed.ok) setOrder(await refreshed.json());
  }

  const bankPayment = order?.payments.find((payment) => payment.method === "BANK_TRANSFER");
  const currentStep = order ? steps.indexOf(order.status) : -1;

  return (
    <main className="section">
      <section className="container card order-tracking">
        <p className="eyebrow">Seguimiento del pedido</p>
        <h1>{order?.number || "Tu pedido"}</h1>
        {!token ? <p className="admin-error" role="alert">Abre este pedido desde el mismo navegador donde realizaste la compra.</p> : error ? <p className="admin-error" role="alert">{error}</p> : !order ? <p>Cargando pedido…</p> : (
          <>
            <div className="order-status"><span>Estado actual</span><strong>{labels[order.status] || order.status}</strong></div>
            {!['CANCELLED', 'EXPIRED'].includes(order.status) ? (
              <ol className="order-progress" aria-label="Progreso del pedido">
                {steps.map((step, index) => <li key={step} className={index <= currentStep ? "is-complete" : ""}><span>{index + 1}</span><small>{labels[step]}</small></li>)}
              </ol>
            ) : null}
            <div className="order-products">
              <h2>Resumen</h2>
              {order.items.map((item) => <p key={item.id}><span>{item.quantity} × {item.productName}</span><strong>{money(item.unitPriceCents * item.quantity)}</strong></p>)}
            </div>
            <div className="order-totals">
              <p>Productos <strong>{money(order.subtotalCents)}</strong></p>
              {order.shippingCents !== null ? <p>Envío <strong>{money(order.shippingCents)}</strong></p> : null}
              {order.totalCents !== null ? <p className="order-total">Total <strong>{money(order.totalCents)}</strong></p> : null}
            </div>
            {order.status === "PENDING_QUOTE" ? <p className="notice">Recibimos tu solicitud. Te avisaremos cuando el administrador confirme el costo de envío.</p> : null}
            {order.status === "AWAITING_PAYMENT" ? (
              <div className="payment-panel">
                <h2>Pago por transferencia</h2>
                <p className="muted">Consulta los datos bancarios y conserva el número de tu pedido.</p>
                <button className="btn btn-primary" disabled={busy} onClick={requestTransfer}>{busy ? "Preparando…" : bankPayment ? "Mostrar instrucciones nuevamente" : "Ver instrucciones de transferencia"}</button>
                {bankPayment ? <>
                  <p className="payment-state">Verificación: <strong>{bankPayment.status === "PENDING" ? bankPayment.receipt ? "comprobante en revisión" : "esperando comprobante" : bankPayment.status === "FAILED" ? "comprobante rechazado" : bankPayment.status}</strong></p>
                  {bankPayment.status === "FAILED" && bankPayment.receipt?.reviewNote ? <p className="admin-error">Motivo: {bankPayment.receipt.reviewNote}</p> : null}
                  {bankPayment.status !== "SUCCEEDED" ? <form className="receipt-upload" onSubmit={uploadReceipt}>
                    <label className="receipt-dropzone"><span>{selectedFile ? selectedFile.name : bankPayment.receipt ? "Reemplazar comprobante" : "Seleccionar comprobante"}</span><small>JPG, PNG, WebP o PDF · máximo 5 MB</small><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} /></label>
                    <button className="btn btn-ghost" disabled={!selectedFile || uploading}>{uploading ? "Subiendo…" : "Enviar comprobante"}</button>
                  </form> : null}
                  {bankPayment.receipt ? <p className="receipt-saved">Archivo recibido: <strong>{bankPayment.receipt.originalName}</strong></p> : null}
                </> : null}
              </div>
            ) : null}
            {['PAID', 'PROCESSING'].includes(order.status) ? <p className="notice success">Pago confirmado. Estamos preparando tu pedido.</p> : null}
            {order.status === "SHIPPED" ? <p className="notice success">Tu pedido ya fue enviado. Pronto recibirás novedades de la entrega.</p> : null}
            {order.status === "COMPLETED" ? <p className="notice success">Pedido entregado. Gracias por comprar en DyCosmetic.</p> : null}
            {paymentMessage ? <p className="payment-instructions" role="status">{paymentMessage}</p> : null}
          </>
        )}
        <div className="actions"><Link className="btn btn-ghost" href="/catalog">Seguir comprando</Link></div>
      </section>
    </main>
  );
}
