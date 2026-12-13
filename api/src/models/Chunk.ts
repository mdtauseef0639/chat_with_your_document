import { Schema, model, type InferSchemaType } from "mongoose";

// A searchable piece of one version of a document.
// userId and versionId are stored on every chunk so vector/keyword search can filter on them
// directly (as index filter fields) without a join.
const chunkSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true },
    versionId: { type: Schema.Types.ObjectId, ref: "DocVersion", required: true },
    page: { type: Number, required: true },
    chunkIndex: { type: Number, required: true },
    content: { type: String, required: true },
    isTable: { type: Boolean, default: false },
    embedding: { type: [Number], required: true },
  },
  { timestamps: false, versionKey: false },
);

chunkSchema.index({ versionId: 1 });
chunkSchema.index({ documentId: 1 });

export type ChunkDoc = InferSchemaType<typeof chunkSchema>;
export const Chunk = model("Chunk", chunkSchema);
