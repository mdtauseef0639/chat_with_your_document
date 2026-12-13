import { Schema, model, Types, type InferSchemaType } from "mongoose";

// A logical document ("HR Policy"). Its content lives in versions; exactly one version is current.
const documentSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 255 },
    // "processing" until the first version is ready; "failed" if the first version never made it.
    status: { type: String, enum: ["processing", "ready", "failed"], default: "processing" },
    /** The ONLY version retrieval may search. null until the first version is processed. */
    currentVersionId: { type: Schema.Types.ObjectId, ref: "DocVersion", default: null },
    currentVersionNumber: { type: Number, default: 0 },
    /** Incremented atomically to hand out version numbers. */
    versionCounter: { type: Number, default: 0 },
    pageCount: { type: Number, default: null },
    /** Why the most recent upload failed (cleared when a version succeeds). */
    lastError: { type: String, default: null },
  },
  { timestamps: true },
);

export type DocumentDoc = InferSchemaType<typeof documentSchema> & { _id: Types.ObjectId };
export const DocumentModel = model("Document", documentSchema);
