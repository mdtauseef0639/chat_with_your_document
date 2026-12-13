"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentSummary } from "@virallens/shared";
import { api } from "@/lib/api";

const POLL_MS = 3000;

function uploadPdf(path: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return api<DocumentSummary>(path, { method: "POST", body: form });
}

export function DocumentsPanel({ onChange }: { onChange?: (docs: DocumentSummary[]) => void }) {
  const [docs, setDocs] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const newDocInput = useRef<HTMLInputElement>(null);
  const versionInput = useRef<HTMLInputElement>(null);
  const [versionTarget, setVersionTarget] = useState<DocumentSummary | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api<DocumentSummary[]>("/documents");
      setDocs(list);
      onChange?.(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load documents");
    }
  }, [onChange]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll only while something is processing.
  const busy = docs?.some((d) => d.status === "processing" || d.updating) ?? false;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [busy, load]);

  async function run(task: () => Promise<unknown>) {
    setError(null);
    setUploading(true);
    try {
      await task();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function onNewDocument(file: File) {
    // Same name as an existing document? Ask whether it's a new version (explicit, never automatic).
    const base = file.name.replace(/\.pdf$/i, "").trim().toLowerCase();
    const match = docs?.find((d) => d.name.toLowerCase() === base);
    if (
      match &&
      window.confirm(
        `"${match.name}" already exists.\n\nOK: upload as a NEW VERSION (answers will use only the new one).\nCancel: keep both as separate documents.`,
      )
    ) {
      return run(() => uploadPdf(`/documents/${match.id}/versions`, file));
    }
    return run(() => uploadPdf("/documents", file));
  }

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Your documents</h2>
        <button
          onClick={() => newDocInput.current?.click()}
          disabled={uploading}
          className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
        >
          {uploading ? "Uploading…" : "Upload PDF"}
        </button>
        <input
          ref={newDocInput}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void onNewDocument(file);
          }}
        />
        <input
          ref={versionInput}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file && versionTarget) void run(() => uploadPdf(`/documents/${versionTarget.id}/versions`, file));
          }}
        />
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {docs === null ? (
        <p className="mt-4 text-sm text-stone-500">Loading…</p>
      ) : docs.length === 0 ? (
        <p className="mt-4 rounded-md border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
          No documents yet. Upload a PDF to start asking questions about it.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-stone-200 rounded-md border border-stone-200 bg-white">
          {docs.map((d) => (
            <li key={d.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium" title={d.name}>
                  {d.name}
                </p>
                <StatusLine doc={d} />
                {d.error && <p className="mt-1 text-xs text-red-700">{d.error}</p>}
              </div>
              {d.status !== "processing" && (
                <button
                  onClick={() => {
                    setVersionTarget(d);
                    versionInput.current?.click();
                  }}
                  disabled={uploading || d.updating}
                  className="shrink-0 rounded-md border border-stone-300 px-2.5 py-1 text-xs hover:bg-stone-100 disabled:opacity-50"
                >
                  New version
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StatusLine({ doc }: { doc: DocumentSummary }) {
  if (doc.status === "processing") {
    return <p className="mt-0.5 text-xs text-amber-700">Processing… reading pages and indexing</p>;
  }
  if (doc.status === "failed") {
    return <p className="mt-0.5 text-xs text-red-700">Failed</p>;
  }
  const pages = doc.pageCount ? `${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}` : null;
  const details = [`v${doc.versionNumber}`, pages].filter(Boolean).join(" · ");
  return (
    <p className="mt-0.5 text-xs text-stone-500">
      <span className="text-emerald-700">Ready</span> · {details}
      {doc.updating && <span className="text-amber-700"> · new version processing (answers use v{doc.versionNumber} until it&apos;s ready)</span>}
    </p>
  );
}
