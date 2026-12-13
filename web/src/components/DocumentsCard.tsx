"use client";

import { useRef, useState } from "react";
import type { DocumentSummary } from "@virallens/shared";
import type { DocumentsState } from "@/lib/useDocuments";
import { StatusPill } from "./StatusPill";

function detail(doc: DocumentSummary) {
  if (doc.status === "processing") return "Reading pages and indexing…";
  if (doc.status === "failed") return "Couldn't be processed";
  const pages = doc.pageCount ? `${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}` : "";
  const base = [`v${doc.versionNumber}`, pages].filter(Boolean).join(" · ");
  return doc.updating ? `${base} · answering from v${doc.versionNumber} until the new version is ready` : base;
}

export function DocumentsCard({ state, onDeleted }: { state: DocumentsState; onDeleted?: (redactedAnswers: number) => void }) {
  const { docs, uploading, uploadNew, uploadVersion, deleteDoc, error } = state;
  const [deleting, setDeleting] = useState<string | null>(null);

  async function onDelete(doc: DocumentSummary) {
    const ok = window.confirm(
      `Delete "${doc.name}" permanently?\n\nThis removes the file, all of its versions, its search index, and any earlier answers that were based on it. This can't be undone.`,
    );
    if (!ok) return;
    setDeleting(doc.id);
    const redacted = await deleteDoc(doc.id);
    setDeleting(null);
    if (redacted !== null) onDeleted?.(redacted);
  }
  const newInput = useRef<HTMLInputElement>(null);
  const versionInput = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const shown = (docs ?? []).filter((d) => d.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-medium text-slate-900">
          Your documents <span className="text-xs font-normal text-slate-400">{docs?.length ?? 0}</span>
        </h2>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search by name"
          className="h-8 min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-sky-400 sm:max-w-56"
        />
        <button
          onClick={() => newInput.current?.click()}
          disabled={uploading}
          className="ml-auto rounded-full border border-sky-300 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50"
        >
          {uploading ? "Uploading…" : "Upload PDF"}
        </button>
      </div>

      <input
        ref={newInput}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void uploadNew(f);
        }}
      />
      <input
        ref={versionInput}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f && target) void uploadVersion(target, f);
        }}
      />

      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

      {docs === null ? (
        <p className="mt-4 text-sm text-slate-400">Loading…</p>
      ) : docs.length === 0 ? (
        <button
          onClick={() => newInput.current?.click()}
          className="mt-4 w-full rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 hover:border-sky-300 hover:bg-sky-50/50"
        >
          <span className="block font-medium text-slate-700">Upload your first PDF</span>
          Contracts, policies, manuals, reports. Long files with tables are fine.
        </button>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {shown.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${d.status === "failed" ? "bg-rose-400" : d.status === "ready" ? "bg-emerald-400" : "bg-sky-400"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-800" title={d.name}>{d.name}</p>
                <p className="truncate text-xs text-slate-400">{detail(d)}</p>
                {d.error && <p className="mt-0.5 text-xs text-rose-600">{d.error}</p>}
              </div>
              <StatusPill doc={d} />
              {d.status !== "processing" && (
                <button
                  onClick={() => {
                    setTarget(d.id);
                    versionInput.current?.click();
                  }}
                  disabled={uploading || d.updating}
                  className="hidden shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-40 sm:inline-block"
                >
                  New version
                </button>
              )}
              <button
                onClick={() => void onDelete(d)}
                disabled={deleting === d.id}
                aria-label={`Delete ${d.name}`}
                title="Delete permanently"
                className="shrink-0 rounded-full px-2 py-1 text-[11px] text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
              >
                {deleting === d.id ? "Deleting…" : "Delete"}
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="py-3 text-sm text-slate-400">No documents match “{filter}”.</li>}
        </ul>
      )}
    </section>
  );
}
