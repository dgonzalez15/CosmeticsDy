"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";

export default function CheckoutPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const body = {
      name: form.get("name"), email: form.get("email"), phone: form.get("phone"), notes: form.get("notes"),
      address: { province: form.get("province"), city: form.get("city"), line1: form.get("line1"), line2: form.get("line2"), reference: form.get("reference") },
    };
    const response = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setError(data.error || "No se pudo crear el pedido"); return; }
    sessionStorage.setItem(`order:${data.id}`, data.lookupToken);
    router.push(`/order/${data.id}`);
  }

  return <><Navbar /><main className="section checkout-page">
    <div className="container section-header"><p className="eyebrow">Finalizar solicitud</p><h1>¿Dónde entregamos tu pedido?</h1><p className="muted">No necesitas crear una cuenta y todavía no realizarás ningún pago.</p></div>
    <div className="container checkout-layout">
      <form className="card checkout-form" onSubmit={submit}>
        <fieldset><legend>Información de contacto</legend><div className="form-grid">
          <label className="field field-wide"><span>Nombre completo</span><input name="name" autoComplete="name" placeholder="Ej. Daniela González" required /></label>
          <label className="field"><span>Correo electrónico</span><input name="email" type="email" autoComplete="email" placeholder="nombre@correo.com" required /></label>
          <label className="field"><span>Teléfono</span><input name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="09XXXXXXXX" required /></label>
        </div></fieldset>
        <fieldset><legend>Dirección de entrega</legend><div className="form-grid">
          <label className="field"><span>Provincia</span><input name="province" autoComplete="address-level1" required /></label>
          <label className="field"><span>Ciudad</span><input name="city" autoComplete="address-level2" required /></label>
          <label className="field field-wide"><span>Dirección</span><input name="line1" autoComplete="street-address" placeholder="Calle principal, número y calle secundaria" required /></label>
          <label className="field"><span>Complemento <small>(opcional)</small></span><input name="line2" placeholder="Edificio, piso, departamento" /></label>
          <label className="field"><span>Referencia <small>(opcional)</small></span><input name="reference" placeholder="Frente a…, junto a…" /></label>
        </div></fieldset>
        <fieldset><legend>Indicaciones adicionales</legend><label className="field"><span>Notas <small>(opcional)</small></span><textarea name="notes" rows={3} placeholder="Horario preferido u otra indicación" /></label></fieldset>
        {error ? <p className="admin-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary checkout-submit" disabled={busy}>{busy ? "Enviando solicitud…" : "Solicitar cotización de envío"}</button>
      </form>
      <aside className="card checkout-help"><p className="eyebrow">Cómo funciona</p><ol><li><span>1</span><div><strong>Envías tu solicitud</strong><p>Guardamos los productos y tus datos de entrega.</p></div></li><li><span>2</span><div><strong>Cotizamos el envío</strong><p>El administrador confirma el valor según tu ubicación.</p></div></li><li><span>3</span><div><strong>Realizas la transferencia</strong><p>Verás los datos bancarios y enviaremos tu pedido al verificarla.</p></div></li></ol><Link className="text-link" href="/cart">← Volver al carrito</Link></aside>
    </div>
  </main><Footer /></>;
}
