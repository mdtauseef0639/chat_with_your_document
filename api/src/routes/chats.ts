import { Router } from "express";
import { Types } from "mongoose";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { AskResponse, ChatMessage, ChatSummary } from "@virallens/shared";
import { currentUserId, requireAuth } from "../auth/requireAuth";
import { parse } from "../http/validate";
import { Chat, Message, type ChatDoc, type MessageDoc } from "../models/Chat";
import { DocumentModel } from "../models/Document";
import { retrieve } from "../search/retrieve";
import { answerFromSources, NOT_FOUND, type HistoryTurn } from "../ai/answer";

export const chatsRouter = Router();
chatsRouter.use(requireAuth);

const SNIPPET_CHARS = 400;
const HISTORY_TURNS = 4;

const AskBody = z.object({
  question: z.string().trim().min(1, "can't be empty").max(2000),
  chatId: z.string().optional(),
});

// Each question costs AI calls: limit per user, not per IP.
const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  keyGenerator: (req) => req.userId ?? "anonymous",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "You're asking very quickly. Please wait a moment." },
});

function toChatMessage(m: MessageDoc): ChatMessage {
  return {
    id: String(m._id),
    role: m.role as ChatMessage["role"],
    content: m.content,
    refused: m.refused,
    redacted: m.redacted ?? false,
    createdAt: m.createdAt.toISOString(),
    citations: m.citations.map((c) => ({
      ref: c.ref,
      documentId: String(c.documentId),
      documentName: c.documentName,
      page: c.page,
      snippet: c.snippet,
    })),
  };
}

async function findOwnedChat(userId: string, chatId: string) {
  if (!Types.ObjectId.isValid(chatId)) return null;
  return Chat.findOne({ _id: chatId, userId });
}

chatsRouter.get("/", async (req, res) => {
  const chats = await Chat.find({ userId: currentUserId(req) }).sort({ updatedAt: -1 }).limit(50).lean<ChatDoc[]>();
  const list: ChatSummary[] = chats.map((c) => ({
    id: String(c._id),
    title: c.title,
    updatedAt: (c as unknown as { updatedAt: Date }).updatedAt.toISOString(),
  }));
  res.json(list);
});

chatsRouter.get("/:id/messages", async (req, res) => {
  const userId = currentUserId(req);
  const chat = await findOwnedChat(userId, req.params.id);
  if (!chat) {
    res.status(404).json({ error: "Chat not found" });
    return;
  }
  const messages = await Message.find({ chatId: chat._id, userId }).sort({ createdAt: 1 }).lean<MessageDoc[]>();
  res.json(messages.map(toChatMessage));
});

chatsRouter.post("/ask", askLimiter, async (req, res) => {
  const userId = currentUserId(req);
  const body = parse(AskBody, req.body, res);
  if (!body) return;

  let chat = body.chatId ? await findOwnedChat(userId, body.chatId) : null;
  if (body.chatId && !chat) {
    res.status(404).json({ error: "Chat not found" });
    return;
  }

  // Context for follow-up questions: the last few turns of THIS chat.
  const history: HistoryTurn[] = chat
    ? (await Message.find({ chatId: chat._id, userId }).sort({ createdAt: -1 }).limit(HISTORY_TURNS).lean<MessageDoc[]>())
        .reverse()
        .map((m) => ({ role: m.role as HistoryTurn["role"], content: m.content }))
    : [];

  chat ??= await Chat.create({ userId, title: body.question.slice(0, 80) });

  const question = await Message.create({ userId, chatId: chat._id, role: "user", content: body.question });

  let content: string;
  let refused = true;
  let citations: {
    ref: number;
    chunkId: Types.ObjectId;
    documentId: Types.ObjectId;
    documentName: string;
    page: number;
    snippet: string;
  }[] = [];

  const hasReadyDocs = await DocumentModel.exists({ userId, currentVersionId: { $ne: null } });
  if (!hasReadyDocs) {
    content = "You don't have any processed documents yet. Upload a PDF and wait until it shows Ready.";
  } else {
    const chunks = await retrieve(userId, body.question);
    if (chunks.length === 0) {
      content = NOT_FOUND;
    } else {
      const result = await answerFromSources(body.question, chunks, history);
      content = result.answer;
      refused = result.refused;
      citations = result.cited.map((c, i) => ({
        ref: i + 1,
        chunkId: c.chunkId,
        documentId: c.documentId,
        documentName: c.documentName,
        page: c.page,
        snippet: c.content.length > SNIPPET_CHARS ? `${c.content.slice(0, SNIPPET_CHARS)}…` : c.content,
      }));
    }
  }

  const answer = await Message.create({ userId, chatId: chat._id, role: "assistant", content, refused, citations });
  await Chat.updateOne({ _id: chat._id }, { $currentDate: { updatedAt: true } });

  const response: AskResponse = {
    chatId: String(chat._id),
    question: toChatMessage(question.toObject() as MessageDoc),
    answer: toChatMessage(answer.toObject() as MessageDoc),
  };
  res.json(response);
});
