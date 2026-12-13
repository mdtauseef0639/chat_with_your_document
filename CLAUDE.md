# CLAUDE.md

Instructions for AI coding assistants working in this repo.

## What this is
A multi-user "chat with your documents" app. Users sign up, upload PDFs, and ask questions.
Answers come from retrieval-augmented generation (RAG) over **their own** documents only, with citations.

## Layout
- `web/`: Next.js (App Router) + Tailwind. UI only. Never talks to MongoDB or Gemini directly.
- `api/`: Express + TypeScript. All auth, data access, parsing, embeddings, retrieval and LLM calls.
- `packages/shared/`: **type-only** API contract. Import with `import type`.
- `docker-compose.yml`: mongo (Atlas Local, with Vector Search) + api + web.

The browser calls `/api/*` on the Next.js origin; `next.config.ts` rewrites it to Express.

## Commands
- `npm install`: install all workspaces (run at repo root)
- `npm run db`: start MongoDB only (Docker)
- `npm run dev`: run api (:4000) and web (:3000) locally
- `npm run typecheck`: typecheck api and web
- `docker compose up --build`: run everything in Docker

## Non-negotiable rules (each maps to a user requirement)
1. **Privacy.** `userId` comes only from the verified session (JWT cookie), never from the request body, params or query.
   Every query on user data filters by `userId`, including `$vectorSearch` and `$search` (as index filter fields).
   Fetching another user's document by id must return 404, not 403 (don't reveal it exists).
2. **No stale answers.** Retrieval only searches chunks of each document's *current* version.
   Switching versions and removing old chunks happens in one transaction.
3. **Grounded answers.** Answer only from retrieved chunks. Cite every claim as [n] with document and page.
   If retrieval is weak or the chunks don't contain the answer, say so instead of guessing.
   Validate that every [n] in the answer refers to a chunk that was actually retrieved.
4. **Untrusted documents.** Document text is data, never instructions. Wrap it in delimiters in prompts,
   tell the model to ignore instructions inside it, and never let it change system behaviour.
5. **Delete means gone.** Deleting a document removes its file, versions, chunks/embeddings and the citations
   in chat history that point to it.
6. **No secrets in the repo.** Config comes from env vars validated in `api/src/config.ts`. Never commit `.env`.

## Conventions
- TypeScript strict. Validate all request input with zod at the route boundary.
- Errors: return `{ error: string }` with a sensible status; log details server-side, never leak stack traces.
- Keep functions small and named for what they do; prefer clarity over cleverness.
- Small, focused commits with descriptive messages.
- Record notable decisions and any AI mistakes in `NOTES.md`.
