import { Router, type RequestHandler } from "express";
import multer from "multer";
import mongoose, { Types } from "mongoose";
import type { DeleteDocumentResponse, DocumentSummary } from "@virallens/shared";
import { deleteDocument } from "../ingest/deleteDocument";
import { config } from "../config";
import { currentUserId, requireAuth } from "../auth/requireAuth";
import { DocumentModel, type DocumentDoc } from "../models/Document";
import { DocVersion } from "../models/DocVersion";
import { deleteFile, saveFile } from "../storage/files";
import { inspectPdf } from "../ingest/parse";

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

// ---------- helpers ----------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

/** multer with JSON errors instead of HTML/500s. */
const receiveFile: RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const tooBig = err.code === "LIMIT_FILE_SIZE";
      res.status(tooBig ? 413 : 400).json({ error: tooBig ? `Files can be at most ${config.MAX_UPLOAD_MB} MB` : err.message });
      return;
    }
    if (err) return next(err);
    next();
  });
};

interface ValidPdf {
  buffer: Buffer;
  fileName: string;
  name: string;
}

/** Checks the upload really is a readable PDF (by content, not by the name the client sent). */
async function validatePdf(file: Express.Multer.File | undefined): Promise<ValidPdf | string> {
  if (!file) return "Choose a PDF file to upload";
  if (file.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") return "Only PDF files are supported";
  try {
    const pages = await inspectPdf(file.buffer);
    if (pages === 0) return "This PDF has no pages";
    if (pages > config.MAX_PAGES_PER_PDF) {
      return `This PDF has ${pages} pages. This demo accepts up to ${config.MAX_PAGES_PER_PDF} pages per file.`;
    }
  } catch (err) {
    if (err instanceof Error && /encrypt/i.test(err.message)) return "Password-protected PDFs aren't supported";
    return "This PDF is damaged or can't be read";
  }
  // Browsers send the filename as UTF-8 but multer decodes it as latin1.
  const fileName = Buffer.from(file.originalname, "latin1").toString("utf8").slice(0, 255);
  const name = fileName.replace(/\.pdf$/i, "").trim() || "Untitled document";
  return { buffer: file.buffer, fileName, name };
}

/** Finds a document only if it belongs to the current user. Anything else is "not found". */
async function findOwnedDocument(userId: string, id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  return DocumentModel.findOne({ _id: id, userId });
}

async function versionsInProgress(documentIds: Types.ObjectId[]): Promise<Set<string>> {
  const busy = await DocVersion.find(
    { documentId: { $in: documentIds }, status: { $in: ["pending", "processing"] } },
    { documentId: 1 },
  ).lean();
  return new Set(busy.map((v) => String(v.documentId)));
}

function toSummary(doc: DocumentDoc, hasVersionInProgress: boolean): DocumentSummary {
  return {
    id: String(doc._id),
    name: doc.name,
    status: doc.status as DocumentSummary["status"],
    updating: hasVersionInProgress && doc.currentVersionId !== null,
    versionNumber: doc.currentVersionNumber,
    pageCount: doc.pageCount ?? null,
    error: doc.lastError ?? null,
    createdAt: (doc as unknown as { createdAt: Date }).createdAt.toISOString(),
    updatedAt: (doc as unknown as { updatedAt: Date }).updatedAt.toISOString(),
  };
}

// ---------- routes ----------

/** List the current user's documents. */
documentsRouter.get("/", async (req, res) => {
  const docs = await DocumentModel.find({ userId: currentUserId(req) }).sort({ updatedAt: -1 }).lean<DocumentDoc[]>();
  const busy = await versionsInProgress(docs.map((d) => d._id));
  res.json(docs.map((d) => toSummary(d, busy.has(String(d._id)))));
});

documentsRouter.get("/:id", async (req, res) => {
  const doc = await findOwnedDocument(currentUserId(req), req.params.id);
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const busy = await versionsInProgress([doc._id]);
  res.json(toSummary(doc, busy.has(String(doc._id))));
});

/** Upload a new document. Processing happens in the background; poll the list for status. */
documentsRouter.post("/", receiveFile, async (req, res) => {
  const userId = currentUserId(req);
  if ((await DocumentModel.countDocuments({ userId })) >= config.MAX_DOCS_PER_USER) {
    res.status(400).json({ error: `This demo allows up to ${config.MAX_DOCS_PER_USER} documents per account. Delete one to upload another.` });
    return;
  }
  const pdf = await validatePdf(req.file);
  if (typeof pdf === "string") {
    res.status(400).json({ error: pdf });
    return;
  }

  const fileId = await saveFile(pdf.buffer, pdf.fileName, { userId });
  const session = await mongoose.startSession();
  try {
    let created: DocumentDoc | null = null;
    await session.withTransaction(async () => {
      const [doc] = await DocumentModel.create([{ userId, name: pdf.name, versionCounter: 1 }], { session });
      await DocVersion.create(
        [{ userId, documentId: doc._id, versionNumber: 1, fileId, fileName: pdf.fileName, sizeBytes: pdf.buffer.length }],
        { session },
      );
      created = doc.toObject() as DocumentDoc;
    });
    res.status(202).json(toSummary(created!, true));
  } catch (err) {
    await deleteFile(fileId); // don't leave an orphaned file behind
    throw err;
  } finally {
    await session.endSession();
  }
});

/** Permanently delete a document: file, all versions, chunks/embeddings, and answers built from it. */
documentsRouter.delete("/:id", async (req, res) => {
  const result = await deleteDocument(currentUserId(req), req.params.id);
  if (!result) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const body: DeleteDocumentResponse = { deleted: true, redactedAnswers: result.redactedAnswers };
  res.json(body);
});

/** Upload a newer version of an existing document. The old version keeps answering until the new one is ready. */
documentsRouter.post("/:id/versions", receiveFile, async (req, res) => {
  const userId = currentUserId(req);
  const existing = await findOwnedDocument(userId, req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const pdf = await validatePdf(req.file);
  if (typeof pdf === "string") {
    res.status(400).json({ error: pdf });
    return;
  }

  const fileId = await saveFile(pdf.buffer, pdf.fileName, { userId });
  try {
    // Atomic increment: two quick uploads get distinct version numbers.
    const doc = await DocumentModel.findOneAndUpdate(
      { _id: existing._id, userId },
      { $inc: { versionCounter: 1 }, $set: { lastError: null } },
      { new: true },
    );
    if (!doc) throw new Error("Document disappeared during upload");
    await DocVersion.create({
      userId,
      documentId: doc._id,
      versionNumber: doc.versionCounter,
      fileId,
      fileName: pdf.fileName,
      sizeBytes: pdf.buffer.length,
    });
    res.status(202).json(toSummary(doc.toObject() as DocumentDoc, true));
  } catch (err) {
    await deleteFile(fileId);
    throw err;
  }
});
