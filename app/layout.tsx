import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "../styles/globals.css";
import WhatsAppButton from "../components/WhatsAppButton";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DyCosmetic | Belleza premium y cuidado personal",
  description:
    "Descubre DyCosmetic: cosmética premium, fórmulas efectivas y asesoría personalizada. Compra segura y envíos rápidos.",
  metadataBase: new URL("https://dycosmetic.example.com"),
  openGraph: {
    title: "DyCosmetic | Belleza premium y cuidado personal",
    description:
      "Cosmética de alto rendimiento con ingredientes profesionales. Explora el catálogo y compra fácil por WhatsApp.",
    url: "https://dycosmetic.example.com",
    siteName: "DyCosmetic",
    locale: "es_ES",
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
    <html lang="es" className={poppins.variable}>
      <body>
        {children}
        <WhatsAppButton />
      </body>
    </html>
  );
}
