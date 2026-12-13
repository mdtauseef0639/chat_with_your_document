"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AskResponse, ChatMessage, ChatSummary } from "@virallens/shared";
import { api, postJson } from "@/lib/api";
import { useRequireUser } from "@/lib/useUser";
import { WAKING_MESSAGE } from "@/lib/wake";
import { useDocuments } from "@/lib/useDocuments";
import { Sidebar } from "@/components/Sidebar";
import { DocumentsCard } from "@/components/DocumentsCard";
import { Conversation } from "@/components/Conversation";
import { Composer } from "@/components/Composer";

function displayName(email: string) {
  const local = email.split("@")[0].split(/[._+-]/)[0] ?? "";
  return local ? local[0].toUpperCase() + local.slice(1) : "there";
}

export default function HomePage() {
  const { user, logout, waking } = useRequireUser();
  const docs = useDocuments();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    try {
      setChats(await api<ChatSummary[]>("/chats"));
    } catch {
      /* the sidebar just stays empty */
    }
  }, []);

  useEffect(() => {
    if (user) void loadChats();
  }, [user, loadChats]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  async function openChat(id: string) {
    setMenuOpen(false);
    setAskError(null);
    setChatId(id);
    try {
      setMessages(await api<ChatMessage[]>(`/chats/${id}/messages`));
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Couldn't open that chat");
    }
  }

  function newChat() {
    setMenuOpen(false);
    setChatId(null);
    setMessages([]);
    setAskError(null);
  }

  async function ask(question: string): Promise<boolean> {
    setAskError(null);
    setPending(question);
    try {
      const res = await postJson<AskResponse>("/chats/ask", { question, ...(chatId ? { chatId } : {}) });
      setChatId(res.chatId);
      setMessages((m) => [...m, res.question, res.answer]);
      void loadChats();
      return true;
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Something went wrong");
      return false;
    } finally {
      setPending(null);
    }
  }

  if (!user) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-8">
        <p className="flex max-w-sm items-center gap-2 text-sm text-slate-500">
          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-sky-500" />
          {waking ? WAKING_MESSAGE : "Loading…"}
        </p>
      </main>
    );
  }

  const inConversation = messages.length > 0 || pending !== null;

  return (
    <div className="flex h-dvh flex-col bg-white text-slate-900 md:flex-row">
      {/* Mobile top bar */}
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 md:hidden">
        <span className="text-sm font-medium">Chat with your documents</span>
        <button onClick={() => setMenuOpen((o) => !o)} className="rounded-full px-3 py-1 text-xs ring-1 ring-slate-200" aria-expanded={menuOpen}>
          {menuOpen ? "Close" : "Menu"}
        </button>
      </header>

      <aside className={`${menuOpen ? "block" : "hidden"} max-h-[70dvh] border-b border-slate-200 bg-slate-50 md:block md:max-h-none md:w-64 md:shrink-0 md:border-b-0 md:border-r`}>
        <Sidebar
          user={user}
          chats={chats}
          activeChatId={chatId}
          readyCount={docs.readyCount}
          onNewChat={newChat}
          onOpenChat={openChat}
          onLogout={logout}
        />
      </aside>

      <main className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-8 sm:px-8">
          {inConversation ? (
            <Conversation messages={messages} pending={pending} />
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6">
              <div>
                <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
                  <span className="rounded-lg bg-sky-100 px-2 text-sky-700">Welcome, {displayName(user.email)}</span>
                </h1>
                <p className="mt-2 text-3xl font-medium tracking-tight text-slate-300 sm:text-4xl">What do you want to find out?</p>
              </div>
              <div className="hidden gap-3 sm:grid sm:grid-cols-3">
                {[
                  ["Grounded", "Answers come only from your documents, never from guesswork."],
                  ["Cited", "Every claim links to the document and page it came from."],
                  ["Private", "Only you can see your documents and anything taken from them."],
                ].map(([title, body]) => (
                  <div key={title} className="rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-medium text-slate-800">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{body}</p>
                  </div>
                ))}
              </div>
              <DocumentsCard
                state={docs}
                onDeleted={() => {
                  // Answers built from the deleted document were removed on the server: reload what's on screen.
                  if (chatId) void openChat(chatId);
                }}
              />
            </div>
          )}
          <div ref={bottom} />
        </div>

        <div className="border-t border-slate-100 bg-white px-4 py-3 sm:px-8">
          {(askError || (inConversation && docs.error)) && (
            <p role="alert" className="mx-auto mb-2 w-full max-w-3xl rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {askError ?? docs.error}
            </p>
          )}
          <Composer readyCount={docs.readyCount} busy={pending !== null} uploading={docs.uploading} onAsk={ask} onUpload={(f) => void docs.uploadNew(f)} />
        </div>
      </main>
    </div>
  );
}
