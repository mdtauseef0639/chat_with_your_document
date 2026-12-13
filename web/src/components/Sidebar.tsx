"use client";

import type { ChatSummary, PublicUser } from "@virallens/shared";

function groupByDay(chats: ChatSummary[]) {
  const today = new Date().toDateString();
  const groups: { label: string; items: ChatSummary[] }[] = [
    { label: "Today", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const c of chats) groups[new Date(c.updatedAt).toDateString() === today ? 0 : 1].items.push(c);
  return groups.filter((g) => g.items.length);
}

interface Props {
  user: PublicUser;
  chats: ChatSummary[];
  activeChatId: string | null;
  readyCount: number;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onLogout: () => void;
}

export function Sidebar({ user, chats, activeChatId, readyCount, onNewChat, onOpenChat, onLogout }: Props) {
  const initial = user.email.slice(0, 1).toUpperCase();
  return (
    <nav className="flex h-full flex-col gap-5 p-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-sm font-medium text-sky-700">{initial}</span>
        <span className="min-w-0 truncate text-sm text-slate-700" title={user.email}>{user.email}</span>
      </div>

      <div className="space-y-0.5">
        <button
          onClick={onNewChat}
          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${activeChatId === null ? "bg-white font-medium text-slate-900 shadow-[0_0_0_1px_rgb(226_232_240)]" : "text-slate-600 hover:bg-white"}`}
        >
          Home <span className="text-xs text-slate-400">{readyCount} ready</span>
        </button>
        <button onClick={onNewChat} className="flex w-full items-center rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-white">
          New chat
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        {groupByDay(chats).map((g) => (
          <div key={g.label}>
            <p className="px-3 pb-1 text-xs text-slate-400">{g.label}</p>
            {g.items.map((c) => (
              <button
                key={c.id}
                onClick={() => onOpenChat(c.id)}
                title={c.title}
                className={`block w-full truncate rounded-lg px-3 py-1.5 text-left text-[13px] ${c.id === activeChatId ? "bg-white text-slate-900 shadow-[0_0_0_1px_rgb(226_232_240)]" : "text-slate-600 hover:bg-white"}`}
              >
                {c.title}
              </button>
            ))}
          </div>
        ))}
        {chats.length === 0 && <p className="px-3 text-xs text-slate-400">Your conversations will appear here.</p>}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
        <p className="font-medium text-slate-700">Answers you can check</p>
        <p className="mt-1">Every answer cites the document and page. If your documents don&apos;t say, you&apos;ll be told.</p>
      </div>
      <button onClick={onLogout} className="rounded-lg px-3 py-2 text-left text-sm text-slate-500 hover:bg-white">
        Log out
      </button>
    </nav>
  );
}
