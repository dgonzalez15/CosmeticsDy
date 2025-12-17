export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <div className="logo" aria-label="DyCosmetic">
            <img className="logo-mark" src="/logo.png" alt="Logo DyCosmetic" />
            <span className="logo-text">DyCosmetic</span>
          </div>
          <p className="muted">Belleza premium, creada para tu bienestar diario.</p>
        </div>
        <div className="footer-links">
          <a href="mailto:hola@dycosmetic.com" className="nav-link">
            hola@dycosmetic.com
          </a>
          <a href="https://www.instagram.com" target="_blank" rel="noreferrer" className="nav-link">
            Instagram
          </a>
          <a href="/catalog" className="nav-link">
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
