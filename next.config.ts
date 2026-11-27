import type { NextConfig } from "next";

/*
 * Where /api/* is forwarded. The browser only ever talks to the website's own
 * address, so the session cookie is first-party. Read when the site is built:
 * after changing it on Vercel, redeploy.
 */
const backend = (process.env.API_PROXY_TARGET || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api")
  .trim()
  .replace(/\/+$/, "");
if (!/^https?:\/\//i.test(backend)) {
  throw new Error("API_PROXY_TARGET / NEXT_PUBLIC_API_URL must be the backend's full address, like https://example.onrender.com/api");
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/:path*` }];
  },
  async headers() {
    // API answers are private to one person: Vercel's CDN must not cache them
    return [{ source: "/api/:path*", headers: [{ key: "x-vercel-enable-rewrite-caching", value: "0" }] }];
  },
};

export default nextConfig;
