"use client";

// The demo API runs on a free host that sleeps when idle; the first request can take up to a minute.
// Every caller shares one wait so the server is pinged once, and the UI can show a friendly message.

const MAX_WAIT_MS = 120_000;
let ready: Promise<boolean> | null = null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pingUntilUp(): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < MAX_WAIT_MS) {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok && (await res.json().catch(() => null))?.ok) return true;
    } catch {
      /* still waking */
    }
    await sleep(3000);
  }
  return false;
}

/** Resolves when the API answers. Calls onSlow if that takes more than ~2.5 seconds. */
export async function waitForApi(onSlow?: () => void): Promise<boolean> {
  const timer = setTimeout(() => onSlow?.(), 2500);
  try {
    ready ??= pingUntilUp().then((ok) => {
      if (!ok) ready = null; // let a later call try again
      return ok;
    });
    return await ready;
  } finally {
    clearTimeout(timer);
  }
}

export const WAKING_MESSAGE = "Waking up the server… The free hosting sleeps when idle, so the first load can take up to a minute.";
