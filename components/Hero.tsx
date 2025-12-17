import Link from "next/link";

export default function Hero() {
  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">DyCosmetic</p>
          <h1>Cosmética premium diseñada para tu piel</h1>
          <p className="muted">
            Fórmulas limpias, efectivas y sensoriales. Potencia tu rutina con
            sueros, cremas y tratamientos creados por especialistas en piel y
            bienestar.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" href="/catalog">
              Ver catálogo
            </Link>
            <Link className="btn btn-ghost" href="#trust">
              Conocer la marca
            </Link>
          </div>
          <div className="hero-badges">
            <div className="badge">
              <span className="badge-dot" />
              <div>
                <p className="badge-title">Cuidado consciente</p>
                <p className="muted">Cruelty free y empaques reciclables</p>
              </div>
            </div>
            <div className="badge">
              <span className="badge-dot" />
              <div>
                <p className="badge-title">Resultados visibles</p>
                <p className="muted">Texturas livianas con activos clínicos</p>
              </div>
            </div>
          </div>
        </div>

        <div className="hero-card" aria-hidden="true">
          <div className="hero-blob" />
          <div className="hero-product">
            <div className="hero-product-top">
              <p className="eyebrow">Nuevo</p>
              <p className="hero-product-name">Radiant Glow Serum</p>
              <p className="muted">Vitamina C · Péptidos · Niacinamida</p>
            </div>
            <div className="hero-product-bottom">
              <p className="hero-product-highlight">Ilumina, unifica y protege</p>
              <p className="muted">Ideal para piel mixta y sensible</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
