# Build notes

Running log of decisions, trade-offs and places where the AI was wrong. Feeds the README.

## Decisions

### Monorepo with npm workspaces
`web/` (Next.js), `api/` (Express), `packages/shared/` (types). One lockfile, one commit history,
one `docker compose up`. The shared package is type-only, so it has no build step and can't drift at runtime.

### MongoDB with Atlas Vector Search (Atlas Local in Docker)
Documents, versions, chunks, embeddings and chats live in one database. Privacy filtering, version switching
and deletion are single transactions instead of keeping a separate vector DB in sync, which is exactly where
"stale answers" and "deleted but still searchable" bugs come from. `mongodb/mongodb-atlas-local` gives
vector search and transactions locally, so reviewers need nothing but Docker.

### Gemini free tier for chat and embeddings
Zero cost to run. Trade-off: free-tier data may be used by Google to improve products, which conflicts with
"my documents are private". Mitigation: paid tier or self-hosted embeddings in production (listed as a risk).

### Browser -> Next.js -> Express (rewrite)
The browser only talks to the Next.js origin; `/api/*` is rewritten to Express. One origin means the auth
cookie can be httpOnly + SameSite=Lax with no cross-site cookie setup, and the API is never exposed directly.

### Auth: email + password, JWT in an httpOnly cookie
- Passwords hashed with bcrypt (cost 12); only the hash is stored.
- Session = signed JWT (HS256, 7 days) in an `httpOnly`, `SameSite=Lax` cookie: page JavaScript can't read it
  (limits XSS damage) and it isn't sent on cross-site POSTs (CSRF). `Secure` is on via `COOKIE_SECURE=true` behind HTTPS.
- `requireAuth` middleware is the only place a user id comes from (`currentUserId(req)`), never the request body/params.
- Login gives the same error for "unknown email" and "wrong password", and runs bcrypt against a dummy hash
  when the email doesn't exist, so response time doesn't reveal which emails have accounts.
- Signup does reveal "email already exists" (409). Trade-off: clearer UX vs. account enumeration; acceptable
  for v1 because login is rate-limited. Fix later with email verification.
- Rate limit: 30 auth attempts / 15 min per client IP. `trust proxy = 1` because requests come through the
  Next.js rewrite. Caveat: if the API port were exposed directly, X-Forwarded-For could be spoofed. In Docker
  Compose the API has no published port.
- Not built: email verification, password reset, token revocation (logout clears the cookie; a stolen token
  stays valid until it expires).

## AI mistakes caught
<!-- Format: what the AI produced, how it was caught, the fix. -->

### Testing the wrong app on port 3000
The AI's end-to-end auth test assumed the web app was on http://localhost:3000. The first check
("health via rewrite") failed: it returned an HTML page from a *different* Next.js app already running on
port 3000; Next.js had silently moved ours to 3001. Caught because the test asserted on the JSON response
instead of only checking for HTTP 200. Fix: read the dev server log for the real port, rerun against it, and
make the Docker host port configurable (`WEB_PORT`). Lesson: assert on content, not just status codes.
