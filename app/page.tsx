import Link from "next/link";
import Navbar from "../components/Navbar";
import Hero from "../components/Hero";
import Features from "../components/Features";
import Footer from "../components/Footer";
import { buildWhatsAppUrl } from "../lib/whatsapp";

const trustSignals = [
  {
    title: "Activos de alto desempeño",
    text: "Fórmulas con respaldo técnico para iluminar, reparar y fortalecer la barrera cutánea.",
  },
  {
    title: "Asesoría en cada compra",
    text: "Acompañamiento personalizado para armar tu rutina según objetivos reales de piel.",
  },
  {
    title: "Experiencia confiable",
    text: "Pagos seguros, empaques cuidados y seguimiento activo hasta la entrega final.",
  },
];

export default function HomePage() {
  const whatsappUrl = buildWhatsAppUrl(
    "Hola DyCosmetic, quiero una recomendación personalizada para mi piel."
  );

  return (
    <>
      <Navbar />
      <main>
        <Hero />

        <section id="benefits" className="section">
          <div className="container section-header">
            <p className="eyebrow">Beneficios</p>
            <h2>Rutinas que elevan tu piel</h2>
            <p className="muted">
              Diseñamos productos que combinan eficacia clínica, sensorialidad y un enfoque
              práctico para resultados visibles.
            </p>
          </div>
          <Features />
        </section>

        <section id="trust" className="section">
          <div className="container trust-grid">
            <div className="section-header">
              <p className="eyebrow">Confianza DyCosmetic</p>
              <h2>Compromiso real con calidad y bienestar</h2>
              <p className="muted">
                Más que cosmética: estándares de formulación, seguimiento cercano y una experiencia
                de compra diseñada para simplificar tu rutina.
              </p>
              <div className="actions">
                <Link className="btn btn-primary" href="/catalog">
                  Ver catálogo
                </Link>
                <Link className="btn btn-ghost" href={whatsappUrl} target="_blank" rel="noreferrer">
                  Hablar con asesor
                </Link>
              </div>
            </div>
            <div className="trust-cards">
              {trustSignals.map((item) => (
                <div key={item.title} className="card card-outline">
                  <h3>{item.title}</h3>
                  <p className="muted">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section section-cta">
          <div className="container cta-card">
            <p className="eyebrow">Tu rutina empieza hoy</p>
            <h2>Recibe asesoría rápida y una recomendación adaptada a tu piel</h2>
            <p className="muted">
              Escríbenos por WhatsApp y te ayudamos a elegir los productos correctos sin complicaciones.
            </p>
            <div className="actions">
              <Link className="btn btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">
                Solicitar asesoría
              </Link>
              <Link className="btn btn-ghost" href="/catalog">
                Explorar catálogo
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
