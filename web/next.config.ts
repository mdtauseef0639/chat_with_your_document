import path from "node:path";
import type { NextConfig } from "next";

// Where the Express API lives, as seen from the Next.js server.
// Locally: http://localhost:4000. In Docker Compose: http://api:4000 (service name).
const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // Self-contained server bundle for a small Docker image.
  output: "standalone",
  // No floating dev badge (keeps local screenshots/demos identical to production).
  devIndicators: false,
  // Monorepo: trace files from the repo root so the shared package is included.
  outputFileTracingRoot: path.join(__dirname, ".."),
  async rewrites() {
    // The browser calls /api/*, Next forwards it to Express.
    // One origin for the browser = simple, secure httpOnly cookies, no CORS in the browser.
    return [{ source: "/api/:path*", destination: `${API_INTERNAL_URL}/:path*` }];
  },
};

export default nextConfig;
