import mongoose, { Types } from "mongoose";
import { DocumentModel } from "../models/Document";
import { DocVersion } from "../models/DocVersion";
import { Chunk } from "../models/Chunk";
import { Message } from "../models/Chat";
import { deleteFile } from "../storage/files";

export const REDACTED_TEXT = "This answer was removed because a document it was based on has been deleted.";

/**
 * "When I delete something, I expect it to be gone."
 * In ONE transaction: the document, every version (including ones still processing), every chunk and
 * embedding, and every answer that was built from it. Answers are redacted as a whole, not just their
 * citations: the answer text itself contains information taken from the document.
 * The PDFs are removed from GridFS right after commit (GridFS isn't transactional); any version the
 * worker is still processing is discarded when it finds the document gone.
 *
 * Returns null if the document doesn't exist or isn't the user's (the caller answers 404 either way).
 */
export async function deleteDocument(userId: string, documentId: string): Promise<{ redactedAnswers: number } | null> {
  if (!Types.ObjectId.isValid(documentId)) return null;
  const uid = new Types.ObjectId(userId);
  const docId = new Types.ObjectId(documentId);

  let fileIds: Types.ObjectId[] = [];
  let redactedAnswers = 0;
  let found = false;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      fileIds = [];
      redactedAnswers = 0;
      const doc = await DocumentModel.findOne({ _id: docId, userId: uid }).session(session);
      found = doc !== null;
      if (!doc) return;

      const versions = await DocVersion.find({ documentId: docId, userId: uid }, { fileId: 1 }).session(session).lean();
      fileIds = versions.map((v) => v.fileId as Types.ObjectId);

      await Chunk.deleteMany({ documentId: docId, userId: uid }, { session });
      await DocVersion.deleteMany({ documentId: docId, userId: uid }, { session });
      const redacted = await Message.updateMany(
        { userId: uid, role: "assistant", "citations.documentId": docId },
        { $set: { content: REDACTED_TEXT, citations: [], redacted: true } },
        { session },
      );
      redactedAnswers = redacted.modifiedCount;
      await DocumentModel.deleteOne({ _id: docId }, { session });
    });
  } finally {
    await session.endSession();
  }

  if (!found) return null;
  for (const fileId of fileIds) await deleteFile(fileId);
  return { redactedAnswers };
}
