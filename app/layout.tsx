import type { Metadata } from "next";
import "../styles/globals.css";
import WhatsAppButton from "../components/WhatsAppButton";

function getSiteUrl() {
  const fallback = "https://dycosmetic.com";
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) return fallback;

  try {
    return new URL(value).toString().replace(/\/$/, "");
  } catch {
    return fallback;
  }
}

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "DyCosmetic | Belleza premium y cuidado personal",
  description:
    "Descubre DyCosmetic: cosmética premium, fórmulas efectivas y asesoría personalizada. Compra segura y envíos rápidos.",
  metadataBase: new URL(siteUrl),
  openGraph: {
    title: "DyCosmetic | Belleza premium y cuidado personal",
    description:
      "Cosmética de alto rendimiento con ingredientes profesionales. Explora el catálogo y compra fácil por WhatsApp.",
    url: siteUrl,
    siteName: "DyCosmetic",
    locale: "es_EC",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "DyCosmetic | Belleza premium",
    description: "Cuida tu piel con fórmulas efectivas y elegantes de DyCosmetic.",
  },
  icons: {
    shortcut: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning data-scroll-behavior="smooth">
      <body>
        {children}
        <WhatsAppButton />
      </body>
    </html>
  );
}
