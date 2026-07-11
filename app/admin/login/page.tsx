"use client";

import { useEffect, useState } from "react";

export default function AdminLoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/session", { credentials: "same-origin", cache: "no-store" })
      .then((response) => { if (response.ok) window.location.replace("/admin"); });
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/login", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) return setError(data.error || "No fue posible iniciar sesión");
    const session = await fetch("/api/admin/session", { credentials: "same-origin", cache: "no-store" });
    if (!session.ok) return setError("La sesión fue creada, pero el navegador bloqueó la cookie. Habilita cookies para localhost.");
    window.location.replace("/admin");
  }

  return <main className="section"><section className="container card admin-panel" style={{ maxWidth: 520 }}>
    <p className="eyebrow">Acceso seguro</p><h1>Administración</h1>
    <form className="admin-form" action="/api/admin/login" method="post" onSubmit={submit}>
      <label className="field"><span>Correo</span><input name="email" type="email" autoComplete="username" required /></label>
      <label className="field"><span>Contraseña</span><input name="password" type="password" autoComplete="current-password" required /></label>
      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
    </form>
  </section></main>;
}
