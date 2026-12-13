import type { Request, RequestHandler } from "express";
import { SESSION_COOKIE, verifySession } from "./session";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth from the verified session cookie. The ONLY source of the user's identity. */
      userId?: string;
    }
  }
}

/** Rejects the request with 401 unless it carries a valid session cookie. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const userId = verifySession(req.cookies?.[SESSION_COOKIE]);
  if (!userId) {
    res.status(401).json({ error: "Please log in" });
    return;
  }
  req.userId = userId;
  next();
};

/**
 * Read the authenticated user's id inside a route protected by requireAuth.
 * Never take a user id from req.body, req.params or req.query.
 */
export function currentUserId(req: Request): string {
  if (!req.userId) throw new Error("currentUserId() used on a route without requireAuth");
  return req.userId;
}
