import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config";
import { dbState } from "./db";
import { authRouter } from "./routes/auth";
import { documentsRouter } from "./routes/documents";
import { chatsRouter } from "./routes/chats";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Requests arrive through the Next.js rewrite (one proxy hop): use its X-Forwarded-For
  // so rate limiting sees the real client IP instead of the Next.js server's.
  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/health", (_req, res) => {
    res.json({ ok: true, db: dbState() });
  });

  app.use("/auth", authRouter);
  app.use("/documents", documentsRouter);
  app.use("/chats", chatsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Last-resort error handler: log the details, return a generic message.
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  };
  app.use(onError);

  return app;
}
