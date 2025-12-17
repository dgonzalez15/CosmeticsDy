import Link from "next/link";

const navLinks = [
  { href: "/#benefits", label: "Beneficios" },
  { href: "/#trust", label: "Confianza" },
  { href: "/catalog", label: "Catálogo" },
];

export default function Navbar() {
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link href="/" className="logo" aria-label="DyCosmetic">
          <img className="logo-mark" src="/logo.png" alt="Logo DyCosmetic" />
          <span className="logo-text">DyCosmetic</span>
        </Link>
        <nav className="nav-links" aria-label="Navegación principal">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="nav-link">
              {link.label}
            </Link>
          ))}
        </nav>
        <Link className="btn btn-primary" href="/catalog">
          Ver catálogo
        </Link>
      </div>
    </header>
  );
}
