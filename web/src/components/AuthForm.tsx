"use client";

import { useEffect, useState, type FormEvent } from "react";
import { waitForApi, WAKING_MESSAGE } from "@/lib/wake";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicUser } from "@virallens/shared";
import { postJson } from "@/lib/api";

type Mode = "login" | "signup";

const copy: Record<Mode, { title: string; button: string; switchText: string; switchHref: string; switchLink: string }> = {
  login: {
    title: "Log in",
    button: "Log in",
    switchText: "New here?",
    switchHref: "/signup",
    switchLink: "Create an account",
  },
  signup: {
    title: "Create your account",
    button: "Sign up",
    switchText: "Already have an account?",
    switchHref: "/login",
    switchLink: "Log in",
  },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const text = copy[mode];

  // Start waking the (free, sleeping) API while the user types.
  useEffect(() => {
    let cancelled = false;
    void waitForApi(() => !cancelled && setWaking(true)).then(() => !cancelled && setWaking(false));
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await waitForApi(() => setWaking(true));
      setWaking(false);
      await postJson<PublicUser>(`/auth/${mode}`, { email, password });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <h1 className="text-sm font-medium text-slate-500">Chat With Your Documents</h1>
        <h2 className="mt-1 text-2xl font-semibold">{text.title}</h2>

        {waking && (
          <p className="mt-4 flex gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-sky-500" />
            {WAKING_MESSAGE}
          </p>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm font-medium">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none focus:border-sky-400"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none focus:border-sky-400"
            />
            {mode === "signup" && <span className="mt-1 block text-xs text-slate-500">At least 8 characters.</span>}
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-sky-600 px-3 py-2 font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {busy ? "Please wait…" : text.button}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-600">
          {text.switchText}{" "}
          <Link href={text.switchHref} className="font-medium text-sky-700 underline">
            {text.switchLink}
          </Link>
        </p>
      </div>
    </main>
  );
}
