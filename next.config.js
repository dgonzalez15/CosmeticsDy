/** @type {import('next').NextConfig} */
const isDevelopment = process.env.NODE_ENV !== "production";
const scriptPolicy = isDevelopment
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
  : "script-src 'self' 'unsafe-inline'";
const contentSecurityPolicy = `default-src 'self'; ${scriptPolicy}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`;

const nextConfig = {
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          ...(isDevelopment ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" }]),
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Unificar rutas legacy hacia el catálogo nuevo (Next)
      { source: "/catalog.html", destination: "/catalog", permanent: false },
      { source: "/catalogo", destination: "/catalog", permanent: false },
      { source: "/catalogo/", destination: "/catalog", permanent: false },
      { source: "/catalogo.html", destination: "/catalog", permanent: false },

      // Unificar rutas legacy hacia el admin nuevo (Next)
      { source: "/index.html", destination: "/admin", permanent: false },
      { source: "/admin.html", destination: "/admin", permanent: false }
    ];
  },
};

module.exports = nextConfig;
