import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  // Vercel serves api/*.py itself; elsewhere forward to the local voice server.
  async rewrites() {
    if (process.env.VERCEL) return [];
    return [{ source: "/api/speak", destination: "http://127.0.0.1:8808/api/speak" }];
  },
};

export default nextConfig;
