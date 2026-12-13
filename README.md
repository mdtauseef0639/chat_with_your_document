# Chat With Your Documents

Sign up, upload your PDFs, and ask questions in plain language. Every answer cites the document and page it came from,
and the app says so when your documents don't contain the answer.

> Work in progress. Full README (how it works, decisions, trade-offs, risks) coming with the submission.

## Run it

Requirements: Docker Desktop and a free Gemini API key from https://aistudio.google.com.

```bash
cp .env.example .env      # then set GEMINI_API_KEY and JWT_SECRET
docker compose up --build
```

Open http://localhost:3000.

### Local development

```bash
npm install
npm run db        # MongoDB (Atlas Local) in Docker
npm run dev       # api on :4000, web on :3000
```
