import type { Response, CookieOptions } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";

export const SESSION_COOKIE = "session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface SessionPayload {
  sub: string; // user id
}

const cookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript in the page can't read it (limits XSS damage)
  sameSite: "lax", // not sent on cross-site POSTs (CSRF protection)
  secure: config.COOKIE_SECURE,
  path: "/",
};

export function signSession(userId: string): string {
  const payload: SessionPayload = { sub: userId };
  return jwt.sign(payload, config.JWT_SECRET, { expiresIn: SESSION_TTL_SECONDS, algorithm: "HS256" });
}

/** Returns the user id if the token is valid and unexpired, otherwise null. */
export function verifySession(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof payload === "object" && typeof payload.sub === "string") return payload.sub;
    return null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string) {
  res.cookie(SESSION_COOKIE, signSession(userId), { ...cookieOptions, maxAge: SESSION_TTL_SECONDS * 1000 });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}
