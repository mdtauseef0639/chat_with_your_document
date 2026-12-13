import mongoose, { Types } from "mongoose";

// Uploaded PDFs live in MongoDB GridFS: no separate file store to keep in sync or back up,
// and it works the same locally and on hosts with ephemeral disks (e.g. Cloud Run).

function bucket() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB not connected");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: "files" });
}

export async function saveFile(buffer: Buffer, filename: string, metadata: Record<string, unknown>): Promise<Types.ObjectId> {
  return new Promise((resolve, reject) => {
    const upload = bucket().openUploadStream(filename, { metadata });
    upload.once("error", reject);
    upload.once("finish", () => resolve(upload.id as Types.ObjectId));
    upload.end(buffer);
  });
}

export async function readFile(fileId: Types.ObjectId): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of bucket().openDownloadStream(fileId)) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

/** Deletes a file; ignores "not found" so cleanup can be retried safely. */
export async function deleteFile(fileId: Types.ObjectId): Promise<void> {
  try {
    await bucket().delete(fileId);
  } catch (err) {
    if (err instanceof Error && /FileNotFound|File not found/i.test(err.message)) return;
    throw err;
  }
}
