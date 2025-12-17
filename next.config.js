/** @type {import('next').NextConfig} */
const nextConfig = {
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
