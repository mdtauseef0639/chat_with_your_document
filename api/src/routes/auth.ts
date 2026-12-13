import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { PublicUser } from "@virallens/shared";
import { User } from "../models/User";
import { parse } from "../http/validate";
import { clearSessionCookie, setSessionCookie } from "../auth/session";
import { currentUserId, requireAuth } from "../auth/requireAuth";

const BCRYPT_COST = 12;

// Compared against when the email doesn't exist, so "no such user" and "wrong password"
// take the same time and an attacker can't discover which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-real-password", BCRYPT_COST);

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("must be a valid email").max(254),
  password: z.string().min(8, "must be at least 8 characters").max(128),
});

// Slow down password guessing and signup spam.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again in a few minutes" },
});

function toPublicUser(user: { _id: unknown; email: string }): PublicUser {
  return { id: String(user._id), email: user.email };
}

export const authRouter = Router();

authRouter.post("/signup", authLimiter, async (req, res) => {
  const body = parse(Credentials, req.body, res);
  if (!body) return;

  const passwordHash = await bcrypt.hash(body.password, BCRYPT_COST);
  try {
    const user = await User.create({ email: body.email, passwordHash });
    setSessionCookie(res, String(user._id));
    res.status(201).json(toPublicUser(user));
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === 11000) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }
    throw err;
  }
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const body = parse(Credentials, req.body, res);
  if (!body) return;

  const user = await User.findOne({ email: body.email });
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    // Same message either way: don't reveal whether the email is registered.
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  setSessionCookie(res, String(user._id));
  res.json(toPublicUser(user));
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await User.findById(currentUserId(req));
  if (!user) {
    // Token is valid but the account is gone.
    clearSessionCookie(res);
    res.status(401).json({ error: "Please log in" });
    return;
  }
  res.json(toPublicUser(user));
});
