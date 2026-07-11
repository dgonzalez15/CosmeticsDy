import Link from "next/link";
import Image from "next/image";
import CartNavLink from "./CartNavLink";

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
          <span className="logo-mark-shell" aria-hidden="true">
            <Image suppressHydrationWarning className="logo-mark" src="/logo.png" alt="Logo DyCosmetic" width={42} height={42} />
          </span>
          <span className="logo-text">DyCosmetic</span>
        </Link>
        <nav className="nav-links" aria-label="Navegación principal">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="nav-link">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="nav-actions">
          <CartNavLink />
          <Link className="btn btn-ghost" href="/admin">
            Admin
          </Link>
        </div>
      </div>
    </header>
  );
}
