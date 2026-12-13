import { Schema, model, Types, type InferSchemaType } from "mongoose";

// One uploaded file. Doubles as the processing job: the worker claims "pending" versions.
// Keeping the queue in MongoDB means jobs survive restarts without running Redis.
const docVersionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
    versionNumber: { type: Number, required: true },
    fileId: { type: Schema.Types.ObjectId, required: true }, // GridFS file
    fileName: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    status: { type: String, enum: ["pending", "processing", "ready", "failed"], default: "pending", index: true },
    attempts: { type: Number, default: 0 },
    /** When a worker claimed it; a stale lock means the worker died and the job can be retried. */
    lockedAt: { type: Date, default: null },
    /** Don't retry before this time (backoff after a failure). */
    runAfter: { type: Date, default: () => new Date() },
    pageCount: { type: Number, default: null },
    error: { type: String, default: null },
  },
  { timestamps: true },
);

docVersionSchema.index({ status: 1, runAfter: 1, createdAt: 1 });

export type DocVersionDoc = InferSchemaType<typeof docVersionSchema> & { _id: Types.ObjectId };
export const DocVersion = model("DocVersion", docVersionSchema);
