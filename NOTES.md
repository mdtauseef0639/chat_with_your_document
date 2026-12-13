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

## AI mistakes caught
<!-- Format: what the AI produced, how it was caught, the fix. -->
