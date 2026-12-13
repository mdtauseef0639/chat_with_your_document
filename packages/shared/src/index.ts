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
  /** "processing" only until the FIRST version is ready. */
  status: DocumentStatus;
  /** A newer version is being processed; answers still come from the current one until it's ready. */
  updating: boolean;
  /** Version currently used for answers (0 = none yet). */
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
  /** true when the answer was removed because a document it was based on was deleted */
  redacted: boolean;
  createdAt: string;
}

export interface DeleteDocumentResponse {
  deleted: true;
  /** How many earlier answers were removed because they were based on this document */
  redactedAnswers: number;
}

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface AskRequest {
  question: string;
  chatId?: string;
}

export interface AskResponse {
  chatId: string;
  question: ChatMessage;
  answer: ChatMessage;
}

export interface ApiError {
  error: string;
}
