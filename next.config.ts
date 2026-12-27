import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      // Ninguna otra web puede meter esta dentro de la suya (la segunda, para navegadores antiguos).
      // No limita los scripts: habría que generar cada página en cada visita
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      // A otras webs solo se les dice el dominio, no la página
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ],
  }],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // La raíz del proyecto es esta carpeta (en la de arriba hay otro package-lock.json que no es de este proyecto)
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
