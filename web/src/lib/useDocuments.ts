"use client";

import { useCallback, useEffect, useState } from "react";
import type { DeleteDocumentResponse, DocumentSummary } from "@virallens/shared";
import { api } from "./api";

const POLL_MS = 3000;

function postPdf(path: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return api<DocumentSummary>(path, { method: "POST", body: form });
}

/** Documents list + upload actions, shared by the sidebar, the documents card and the composer. */
export function useDocuments() {
  const [docs, setDocs] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setDocs(await api<DocumentSummary[]>("/documents"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load your documents");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Poll only while something is processing.
  const busy = docs?.some((d) => d.status === "processing" || d.updating) ?? false;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [busy, refresh]);

  const run = useCallback(
    async (task: () => Promise<unknown>) => {
      setError(null);
      setUploading(true);
      try {
        await task();
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading(false);
      }
    },
    [refresh],
  );

  /** New upload. If the name matches an existing document, ask whether it's a new version (never automatic). */
  const uploadNew = useCallback(
    (file: File) => {
      const base = file.name.replace(/\.pdf$/i, "").trim().toLowerCase();
      const match = docs?.find((d) => d.name.toLowerCase() === base);
      if (
        match &&
        window.confirm(
          `"${match.name}" already exists.\n\nOK: upload as a NEW VERSION (answers will use only the new one).\nCancel: keep both as separate documents.`,
        )
      ) {
        return run(() => postPdf(`/documents/${match.id}/versions`, file));
      }
      return run(() => postPdf("/documents", file));
    },
    [docs, run],
  );

  const uploadVersion = useCallback(
    (documentId: string, file: File) => run(() => postPdf(`/documents/${documentId}/versions`, file)),
    [run],
  );

  /** Permanently deletes a document. Returns how many earlier answers were removed, or null on failure. */
  const deleteDoc = useCallback(
    async (documentId: string): Promise<number | null> => {
      setError(null);
      try {
        const res = await api<DeleteDocumentResponse>(`/documents/${documentId}`, { method: "DELETE" });
        await refresh();
        return res.redactedAnswers;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't delete the document");
        return null;
      }
    },
    [refresh],
  );

  const readyCount = docs?.filter((d) => d.status === "ready").length ?? 0;

  return { docs, error, setError, uploading, refresh, uploadNew, uploadVersion, deleteDoc, readyCount };
}

export type DocumentsState = ReturnType<typeof useDocuments>;
