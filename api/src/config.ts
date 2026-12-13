import { z } from "zod";

// Validate environment variables once at startup, so a missing secret fails fast
// with a clear message instead of a confusing error deep inside a request.
const EnvSchema = z.object({
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  GEMINI_API_KEY: z.string().default(""),
  // Model names are configurable so a renamed/retired model is an env change, not a code change.
  // (gemini-2.5-flash is no longer offered to new API keys; checked against models.list on 2026-12-13.)
  GEMINI_PARSE_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_CHAT_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_EMBED_MODEL: z.string().default("gemini-embedding-001"),
  EMBED_DIMENSIONS: z.coerce.number().int().default(768),
  MAX_UPLOAD_MB: z.coerce.number().default(25),
  // Guard rails for a public demo on a free AI quota.
  MAX_DOCS_PER_USER: z.coerce.number().int().default(10),
  MAX_PAGES_PER_PDF: z.coerce.number().int().default(60),
  // Proxy hops in front of the API (Next.js rewrite = 1; Vercel + Render = 2). Used for client IPs in rate limits.
  TRUST_PROXY_HOPS: z.coerce.number().int().default(1),
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  NODE_ENV: z.string().default("development"),
  // Only send the session cookie over HTTPS. Must be "true" when deployed behind HTTPS,
  // "false" for http://localhost (browsers drop Secure cookies on plain HTTP).
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = parsed.data;
export const isProduction = config.NODE_ENV === "production";

if (!config.GEMINI_API_KEY) {
  console.warn("GEMINI_API_KEY is not set: uploads and chat will fail until it is added to .env");
}
