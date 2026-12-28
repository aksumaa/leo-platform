import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/register", destination: "/signup", permanent: false },
      { source: "/knowledge", destination: "/thoughts", permanent: false },
      { source: "/knowledge/new", destination: "/thoughts/new", permanent: false },
      { source: "/knowledge/:id", destination: "/thoughts/:id", permanent: false },
    ];
  },
  turbopack: {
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
