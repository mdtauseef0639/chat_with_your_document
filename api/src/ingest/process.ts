import mongoose, { Types } from "mongoose";
import { ApiError } from "@google/genai";
import { config } from "../config";
import { DocumentModel } from "../models/Document";
import { DocVersion, type DocVersionDoc } from "../models/DocVersion";
import { Chunk } from "../models/Chunk";
import { deleteFile, readFile } from "../storage/files";
import { embedTexts } from "../ai/gemini";
import { parsePdf } from "./parse";
import { chunkPages, embeddingText } from "./chunk";
import { VECTOR_INDEX } from "../search/indexes";

/** An error whose message is safe and useful to show the user. */
export class UserFacingError extends Error {}

const log = (v: DocVersionDoc, msg: string) => console.log(`[ingest] doc ${v.documentId} v${v.versionNumber}: ${msg}`);

/**
 * Parse -> chunk -> embed -> store, then atomically make this version the current one.
 * New chunks are invisible to search until activation, because retrieval only searches each
 * document's currentVersionId. So users never see a half-processed version.
 */
export async function processVersion(version: DocVersionDoc): Promise<void> {
  if (!config.GEMINI_API_KEY) {
    throw new UserFacingError("The server is missing its AI configuration, so documents can't be processed yet.");
  }
  const doc = await DocumentModel.findById(version.documentId);
  if (!doc) {
    log(version, "document was deleted before processing; discarding");
    await discardVersion(version);
    return;
  }

  // Clear leftovers from a previous failed attempt of this same version.
  await Chunk.deleteMany({ versionId: version._id });

  const pdf = await readFile(version.fileId);
  const pages = await parsePdf(pdf, (done, total) => log(version, `transcribed ${done}/${total} pages`));
  const chunks = chunkPages(pages);
  if (chunks.length === 0) {
    throw new UserFacingError("No readable text was found in this PDF.");
  }

  const vectors = await embedTexts(
    chunks.map((c) => embeddingText(doc.name, c)),
    "RETRIEVAL_DOCUMENT",
  );
  await Chunk.insertMany(
    chunks.map((c, i) => ({
      userId: version.userId,
      documentId: version.documentId,
      versionId: version._id,
      page: c.page,
      chunkIndex: i,
      content: c.content,
      isTable: c.isTable,
      embedding: vectors[i],
    })),
  );
  log(version, `stored ${chunks.length} chunks from ${pages.length} pages`);

  await waitUntilSearchable(version, vectors[0]);
  await activateVersion(version, pages.length);
}

/**
 * Atlas Search indexes are eventually consistent: newly inserted chunks become searchable a few
 * seconds later. Don't report "Ready" (and switch versions) until the new chunks can actually be found,
 * otherwise the first question right after upload could wrongly answer "not found".
 */
async function waitUntilSearchable(version: DocVersionDoc, probeVector: number[], timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const hits = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: VECTOR_INDEX,
          path: "embedding",
          queryVector: probeVector,
          numCandidates: 20,
          limit: 1,
          filter: { userId: version.userId, versionId: version._id },
        },
      },
      { $project: { _id: 1 } },
    ]).catch(() => []);
    if (hits.length > 0) {
      log(version, `searchable after ${Math.round((Date.now() - start) / 1000)}s`);
      return;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  log(version, "search index still catching up after 60s; activating anyway");
}

/**
 * In ONE transaction: point the document at this version and delete the previous version's chunks.
 * Either both happen or neither, so answers can never mix old and new versions.
 */
async function activateVersion(version: DocVersionDoc, pageCount: number) {
  let oldFileId: Types.ObjectId | null = null;
  let outcome: "activated" | "deleted" | "stale" = "activated";

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      oldFileId = null;
      const doc = await DocumentModel.findById(version.documentId).session(session);
      if (!doc) {
        outcome = "deleted";
        return;
      }
      // A newer version already became current (uploads processed out of order): this one is stale.
      if (doc.currentVersionNumber >= version.versionNumber) {
        outcome = "stale";
        return;
      }
      const oldVersionId = doc.currentVersionId;
      if (oldVersionId) {
        const old = await DocVersion.findById(oldVersionId).session(session);
        oldFileId = old?.fileId ?? null;
        await Chunk.deleteMany({ versionId: oldVersionId }, { session });
        await DocVersion.deleteOne({ _id: oldVersionId }, { session });
      }
      doc.currentVersionId = version._id;
      doc.currentVersionNumber = version.versionNumber;
      doc.status = "ready";
      doc.pageCount = pageCount;
      doc.lastError = null;
      await doc.save({ session });
      await DocVersion.updateOne(
        { _id: version._id },
        { $set: { status: "ready", pageCount, lockedAt: null, error: null } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  if (outcome !== "activated") {
    log(version, outcome === "deleted" ? "document deleted during processing; discarding" : "a newer version is already current; discarding");
    await discardVersion(version);
    return;
  }
  // The old PDF is deleted after commit (GridFS isn't part of the transaction). If this fails,
  // the file is orphaned but unreachable: no version points to it.
  if (oldFileId) await deleteFile(oldFileId);
  log(version, "is now the current version");
}

/** Remove a version and everything derived from it. */
export async function discardVersion(version: Pick<DocVersionDoc, "_id" | "fileId">) {
  await Chunk.deleteMany({ versionId: version._id });
  await DocVersion.deleteOne({ _id: version._id });
  await deleteFile(version.fileId);
}

/** Message shown to the user when processing fails for good. */
export function describeFailure(err: unknown): string {
  if (err instanceof UserFacingError) return err.message;
  if (err instanceof ApiError) {
    if (err.status === 429) return "The AI service's rate limit was reached. Please upload again in a few minutes.";
    if (err.status === 400) return "The AI service could not read this PDF.";
    if (err.status === 401 || err.status === 403) return "The server's AI key was rejected. Please contact the administrator.";
    return "The AI service is temporarily unavailable. Please try again later.";
  }
  if (err instanceof Error && /GEMINI_API_KEY/.test(err.message)) return "The server is missing its AI configuration.";
  if (err instanceof Error && /too much text|Could not read the transcription/.test(err.message)) return err.message;
  return "This PDF could not be processed.";
}
