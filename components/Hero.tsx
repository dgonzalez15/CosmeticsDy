import Link from "next/link";
import Image from "next/image";
import { buildWhatsAppUrl } from "../lib/whatsapp";

export default function Hero() {
  const heroWhatsAppUrl = buildWhatsAppUrl(
    "Hola DyCosmetic, quiero una asesoría para elegir mi rutina ideal."
  );

  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">Skincare premium</p>
          <h1>Rituales de belleza con resultados visibles desde la primera semana</h1>
          <p className="muted">
            Seleccionamos activos dermatológicos, texturas elegantes y protocolos simples para que
            tu rutina diaria sea efectiva, limpia y fácil de sostener.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" href="/catalog">
              Ver catálogo
            </Link>
            <Link className="btn btn-ghost" href={heroWhatsAppUrl} target="_blank" rel="noreferrer">
              Hablar por WhatsApp
            </Link>
          </div>
          <div className="hero-stats">
            <article className="hero-stat">
              <p className="hero-stat-value">+92%</p>
              <p className="muted">recompra en líneas de tratamiento</p>
            </article>
            <article className="hero-stat">
              <p className="hero-stat-value">24h</p>
              <p className="muted">respuesta promedio de asesoría</p>
            </article>
            <article className="hero-stat">
              <p className="hero-stat-value">Cruelty free</p>
              <p className="muted">ingredientes y procesos responsables</p>
            </article>
          </div>
        </div>

        <div className="hero-card" aria-hidden="true">
          <div className="hero-product">
            <div className="hero-product-top">
              <p className="eyebrow">Lanzamiento</p>
              <p className="hero-product-name">Radiance Recovery Set</p>
              <p className="muted">Vitamina C · Péptidos · Ácido hialurónico</p>
            </div>
            <div className="hero-product-media">
              <Image
                suppressHydrationWarning
                src="/images/product-kit.svg"
                alt="Kit premium de DyCosmetic"
                width={280}
                height={280}
                className="hero-product-image"
                priority
              />
            </div>
            <div className="hero-product-bottom">
              <p className="hero-product-highlight">Diseñado para iluminar, reparar y proteger.</p>
              <p className="muted">Ideal para piel mixta, opaca o con manchas.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
