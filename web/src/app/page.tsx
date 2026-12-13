"use client";

import { useRequireUser } from "@/lib/useUser";
import { DocumentsPanel } from "@/components/DocumentsPanel";

export default function HomePage() {
  const { user, logout } = useRequireUser();

  if (!user) {
    return <main className="p-8 text-sm text-stone-500">Loading…</main>;
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3 sm:px-6">
        <span className="font-semibold">Chat With Your Documents</span>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-stone-500 sm:inline">{user.email}</span>
          <button onClick={logout} className="rounded-md border border-stone-300 px-3 py-1.5 hover:bg-stone-100">
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <DocumentsPanel />
      </main>
    </div>
  );
}
