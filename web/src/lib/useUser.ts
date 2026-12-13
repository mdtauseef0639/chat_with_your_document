"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicUser } from "@virallens/shared";
import { api, ApiError } from "./api";

/**
 * Loads the signed-in user. Redirects to /login when there is no valid session.
 * The server is the source of truth: the page only learns who you are from /auth/me.
 */
export function useRequireUser() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<PublicUser>("/auth/me")
      .then((u) => !cancelled && setUser(u))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) router.replace("/login");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    router.replace("/login");
  }, [router]);

  return { user, logout };
}
