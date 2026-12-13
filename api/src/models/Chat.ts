import { Schema, model, Types, type InferSchemaType } from "mongoose";

const chatSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, maxlength: 120 },
  },
  { timestamps: true },
);

const citationSchema = new Schema(
  {
    ref: { type: Number, required: true },
    chunkId: { type: Schema.Types.ObjectId, required: true },
    // Stored so "delete means gone" can find and remove citations that point at a deleted document.
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true },
    documentName: { type: String, required: true },
    page: { type: Number, required: true },
    snippet: { type: String, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    refused: { type: Boolean, default: false },
    /** Answer text removed because a document it was based on was deleted. */
    redacted: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

messageSchema.index({ chatId: 1, createdAt: 1 });
messageSchema.index({ "citations.documentId": 1 });

export type ChatDoc = InferSchemaType<typeof chatSchema> & { _id: Types.ObjectId };
export type MessageDoc = InferSchemaType<typeof messageSchema> & { _id: Types.ObjectId; createdAt: Date };
export const Chat = model("Chat", chatSchema);
export const Message = model("Message", messageSchema);
