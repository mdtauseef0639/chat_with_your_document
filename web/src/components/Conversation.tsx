"use client";

import { Fragment, useState, type ReactNode } from "react";
import type { ChatMessage, Citation } from "@virallens/shared";

export function Conversation({ messages, pending }: { messages: ChatMessage[]; pending: string | null }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {messages.map((m) => (m.role === "user" ? <UserBubble key={m.id} text={m.content} /> : <Answer key={m.id} message={m} />))}
      {pending && (
        <>
          <UserBubble text={pending} />
          <p className="flex items-center gap-2 text-sm text-slate-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> Searching your documents…
          </p>
        </>
      )}
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-sky-50 px-4 py-2.5 text-sm text-slate-800 ring-1 ring-sky-100">{text}</p>
    </div>
  );
}

function Answer({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState<number | null>(null);

  if (message.redacted) {
    return (
      <div className="max-w-[85%] rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500">
        {message.content}
      </div>
    );
  }

  if (message.refused) {
    return (
      <div className="max-w-[85%] rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm">
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Not found in your documents
        </p>
        <p className="mt-1 whitespace-pre-wrap text-amber-900">{message.content}</p>
      </div>
    );
  }

  return (
    <div className="text-sm text-slate-800">
      <div className="whitespace-pre-wrap leading-relaxed">{withCitations(message.content, (r) => setOpen(open === r ? null : r))}</div>
      {message.citations.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {message.citations.map((c) => (
            <SourceCard key={c.ref} citation={c} open={open === c.ref} onToggle={() => setOpen(open === c.ref ? null : c.ref)} />
          ))}
        </div>
      )}
    </div>
  );
}

function SourceCard({ citation, open, onToggle }: { citation: Citation; open: boolean; onToggle: () => void }) {
  return (
    <div className={`rounded-xl border bg-white transition-colors ${open ? "border-sky-300 sm:col-span-2" : "border-slate-200"}`}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-sky-100 font-mono text-[11px] text-sky-700">{citation.ref}</span>
        <span className="min-w-0 truncate font-medium text-slate-700">{citation.documentName}</span>
        <span className="shrink-0 text-slate-400">p. {citation.page}</span>
        <span className="ml-auto shrink-0 text-sky-600">{open ? "Hide" : "View source"}</span>
      </button>
      {open && (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap border-t border-slate-100 bg-slate-50 px-3 py-2.5 font-sans text-xs leading-relaxed text-slate-600">
          {citation.snippet}
        </pre>
      )}
    </div>
  );
}

/** "[1]" markers become small buttons that open the matching source card. */
function withCitations(text: string, onCite: (ref: number) => void): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const m = /^\[(\d+)\]$/.exec(part);
    if (!m) return <Fragment key={i}>{part}</Fragment>;
    const ref = Number(m[1]);
    return (
      <button
        key={i}
        onClick={() => onCite(ref)}
        title={`View source ${ref}`}
        className="mx-0.5 rounded-md bg-sky-100 px-1.5 align-super font-mono text-[10px] leading-none text-sky-700 hover:bg-sky-600 hover:text-white"
      >
        {ref}
      </button>
    );
  });
}
