import Link from "next/link";
import Navbar from "../components/Navbar";
import Hero from "../components/Hero";
import Features from "../components/Features";
import Footer from "../components/Footer";

const trustSignals = [
  {
    title: "Ingredientes profesionales",
    text: "Fórmulas con activos dermatológicamente probados y resultados visibles.",
  },
  {
    title: "Compra segura",
    text: "Atención personalizada y pagos protegidos con envíos rápidos a todo el país.",
  },
  {
    title: "Marca consciente",
    text: "Productos libres de crueldad, empaques responsables y procesos limpios.",
  },
];

export default function HomePage() {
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
              Diseñamos productos que combinan ciencia, sensorialidad y resultados
              rápidos para tu día a día.
            </p>
          </div>
          <Features />
        </section>

        <section id="trust" className="section">
          <div className="container trust-grid">
            <div className="section-header">
              <p className="eyebrow">Confianza DyCosmetic</p>
              <h2>Compromiso con calidad y bienestar</h2>
              <p className="muted">
                Más que cosmética: te acompañamos con asesoría experta, procesos
                transparentes y estándares de laboratorio.
              </p>
              <div className="actions">
                <Link className="btn btn-primary" href="/catalog">
                  Ver catálogo
                </Link>
                <Link className="btn btn-ghost" href="#benefits">
                  Conocer más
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
      </main>
      <Footer />
    </>
  );
}
