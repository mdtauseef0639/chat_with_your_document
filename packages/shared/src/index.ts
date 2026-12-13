// Shared API contract between api/ and web/.
// Import with `import type { ... } from "@virallens/shared"` so it is erased at build time.

export interface PublicUser {
  id: string;
  email: string;
}

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentSummary {
  id: string;
  name: string;
  status: DocumentStatus;
  /** 1 for the first upload, 2 after the first "new version", ... */
  versionNumber: number;
  pageCount: number | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Citation {
  /** Number used in the answer text, e.g. [1] */
  ref: number;
  documentId: string;
  documentName: string;
  page: number;
  snippet: string;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  citations: Citation[];
  /** true when the assistant declined because the documents did not support an answer */
  refused: boolean;
  createdAt: string;
}

export interface AskRequest {
  question: string;
  chatId?: string;
}

export interface AskResponse {
  chatId: string;
  message: ChatMessage;
}

export interface ApiError {
  error: string;
}
