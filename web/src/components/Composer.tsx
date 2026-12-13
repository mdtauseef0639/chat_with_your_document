"use client";

import { useRef, useState, type FormEvent } from "react";

interface Props {
  readyCount: number;
  busy: boolean;
  uploading: boolean;
  onAsk: (question: string) => Promise<boolean>;
  onUpload: (file: File) => void;
}

export function Composer({ readyCount, busy, uploading, onAsk, onUpload }: Props) {
  const [question, setQuestion] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const canAsk = readyCount > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || busy || !canAsk) return;
    setQuestion("");
    const ok = await onAsk(q);
    if (!ok) setQuestion(q); // keep the text if it failed
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgb(15_23_42/0.04)] focus-within:border-sky-300">
      <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1.5">
        <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 ring-1 ring-sky-100">
          {canAsk ? `Searching ${readyCount} ready ${readyCount === 1 ? "document" : "documents"}` : "No ready documents yet"}
        </span>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="rounded-full px-2.5 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
        >
          {uploading ? "Uploading…" : "Upload PDF"}
        </button>
        <span className="hidden text-[11px] text-slate-400 sm:inline">Answers cite the page they come from</span>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onUpload(f);
          }}
        />
      </div>
      <div className="flex items-end gap-2">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={1}
          maxLength={2000}
          disabled={!canAsk}
          placeholder={canAsk ? "Ask anything about your documents" : "Upload a PDF to start asking questions"}
          className="max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400"
        />
        <button
          type="submit"
          aria-label="Ask"
          disabled={!canAsk || !question.trim() || busy}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </div>
    </form>
  );
}
