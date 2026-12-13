"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { AskResponse, ChatMessage, ChatSummary, Citation } from "@virallens/shared";
import { api, postJson } from "@/lib/api";

export function ChatPanel({ canAsk }: { canAsk: boolean }) {
  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  // Resume the most recent conversation after a refresh.
  useEffect(() => {
    api<ChatSummary[]>("/chats")
      .then(async (chats) => {
        if (!chats.length) return;
        setChatId(chats[0].id);
        setMessages(await api<ChatMessage[]>(`/chats/${chats[0].id}/messages`));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  async function onAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || pending) return;
    setError(null);
    setPending(q);
    setQuestion("");
    try {
      const res = await postJson<AskResponse>("/chats/ask", { question: q, ...(chatId ? { chatId } : {}) });
      setChatId(res.chatId);
      setMessages((m) => [...m, res.question, res.answer]);
    } catch (err) {
      setQuestion(q);
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(null);
    }
  }

  function newChat() {
    setChatId(null);
    setMessages([]);
    setError(null);
  }

  return (
    <section className="flex min-h-[60vh] flex-col rounded-md border border-stone-200 bg-white md:h-[calc(100vh-7.5rem)]">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5">
        <h2 className="font-semibold">Ask your documents</h2>
        {messages.length > 0 && (
          <button onClick={newChat} className="rounded-md border border-stone-300 px-2.5 py-1 text-xs hover:bg-stone-100">
            New chat
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !pending && (
          <div className="mt-10 text-center text-sm text-stone-500">
            <p className="font-medium text-stone-700">Ask a question in plain language.</p>
            <p className="mt-1">Answers come only from your documents, with the page they came from.</p>
            <p className="mt-1">If your documents don&apos;t say, you&apos;ll be told so instead of getting a guess.</p>
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? <UserBubble key={m.id} text={m.content} /> : <AnswerBlock key={m.id} message={m} />,
        )}
        {pending && (
          <>
            <UserBubble text={pending} />
            <p className="text-sm text-stone-500">Searching your documents…</p>
          </>
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={onAsk} className="border-t border-stone-200 p-3">
        {error && (
          <p role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2}
            maxLength={2000}
            disabled={!canAsk}
            placeholder={canAsk ? "Ask about your documents…" : "Upload a PDF and wait until it's Ready to start asking"}
            className="min-w-0 flex-1 resize-none rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-900 disabled:bg-stone-50"
          />
          <button
            type="submit"
            disabled={!canAsk || !question.trim() || !!pending}
            className="self-end rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            Ask
          </button>
        </div>
      </form>
    </section>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-stone-900 px-3 py-2 text-sm text-white">{text}</p>
    </div>
  );
}

function AnswerBlock({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState<number | null>(null);

  if (message.refused) {
    return (
      <div className="max-w-[85%] rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Not found in your documents</p>
        <p className="mt-1 whitespace-pre-wrap">{message.content}</p>
      </div>
    );
  }

  return (
    <div className="max-w-[92%] text-sm">
      <div className="whitespace-pre-wrap leading-relaxed">{withCitationLinks(message.content, (ref) => setOpen(ref))}</div>
      {message.citations.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-xs font-semibold text-stone-500">Sources</p>
          {message.citations.map((c) => (
            <SourceRow key={c.ref} citation={c} open={open === c.ref} onToggle={() => setOpen(open === c.ref ? null : c.ref)} />
          ))}
        </div>
      )}
    </div>
  );
}

function SourceRow({ citation, open, onToggle }: { citation: Citation; open: boolean; onToggle: () => void }) {
  return (
    <div className="rounded-md border border-stone-200">
      <button onClick={onToggle} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-stone-50" aria-expanded={open}>
        <span className="rounded bg-stone-900 px-1.5 font-mono text-[11px] text-white">{citation.ref}</span>
        <span className="truncate font-medium">{citation.documentName}</span>
        <span className="shrink-0 text-stone-500">· page {citation.page}</span>
        <span className="ml-auto shrink-0 text-stone-400">{open ? "Hide" : "Show text"}</span>
      </button>
      {open && (
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-t border-stone-200 bg-stone-50 px-2.5 py-2 font-sans text-xs text-stone-700">
          {citation.snippet}
        </pre>
      )}
    </div>
  );
}

/** Turns "[1]" markers into small buttons that open the matching source. */
function withCitationLinks(text: string, onCite: (ref: number) => void): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const m = /^\[(\d+)\]$/.exec(part);
    if (!m) return <Fragment key={i}>{part}</Fragment>;
    const ref = Number(m[1]);
    return (
      <button
        key={i}
        onClick={() => onCite(ref)}
        className="mx-0.5 rounded bg-stone-200 px-1 align-super font-mono text-[10px] leading-none text-stone-800 hover:bg-stone-900 hover:text-white"
        title={`Show source ${ref}`}
      >
        {ref}
      </button>
    );
  });
}
