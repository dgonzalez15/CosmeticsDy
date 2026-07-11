import Image from "next/image";
import { buildWhatsAppUrl } from "../lib/whatsapp";

export default function Footer() {
  const whatsappUrl = buildWhatsAppUrl("Hola DyCosmetic, quiero asesoría para elegir productos.");

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <div className="logo" aria-label="DyCosmetic">
            <span className="logo-mark-shell" aria-hidden="true">
              <Image suppressHydrationWarning className="logo-mark" src="/logo.png" alt="Logo DyCosmetic" width={42} height={42} />
            </span>
            <span className="logo-text">DyCosmetic</span>
          </div>
          <p className="muted">Belleza premium, creada para tu bienestar diario.</p>
        </div>
        <div className="footer-links" aria-label="Contacto y redes">
          <a href="mailto:hola@dycosmetic.com" className="footer-link">
            hola@dycosmetic.com
          </a>
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="footer-link">
            WhatsApp
          </a>
          <a href="https://www.instagram.com" target="_blank" rel="noreferrer" className="footer-link">
            Instagram
          </a>
          <a href="/catalog" className="footer-link">
            Catálogo
          </a>
        </div>
      </div>
      <div className="container footer-bottom">
        <p className="muted">© {new Date().getFullYear()} DyCosmetic. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
}
