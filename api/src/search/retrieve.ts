import { Types } from "mongoose";
import { DocumentModel } from "../models/Document";
import { Chunk } from "../models/Chunk";
import { embedTexts } from "../ai/gemini";
import { TEXT_INDEX, VECTOR_INDEX } from "./indexes";

export interface RetrievedChunk {
  chunkId: Types.ObjectId;
  documentId: Types.ObjectId;
  documentName: string;
  page: number;
  content: string;
  isTable: boolean;
  /** Atlas cosine score in [0,1] ((1 + cosine) / 2); null if found only by keyword search. */
  vectorScore: number | null;
  /** Reciprocal-rank-fusion score used for the final ordering. */
  score: number;
}

const CANDIDATES = 20; // per search method
const FINAL_K = 6; // chunks given to the model
const RRF_K = 60; // standard RRF constant

interface RawHit {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  versionId: Types.ObjectId;
  page: number;
  content: string;
  isTable: boolean;
  score: number;
}

/**
 * Hybrid retrieval over ONE user's documents, current versions only.
 * - Vector search finds passages that mean the same thing as the question.
 * - Keyword search finds exact terms (names, codes, numbers) that embeddings can miss.
 * Both are restricted inside the search engine via filter fields, then merged with
 * reciprocal rank fusion (rank-based, so the two very different score scales don't need calibrating).
 */
export async function retrieve(userId: string, question: string): Promise<RetrievedChunk[]> {
  const uid = new Types.ObjectId(userId);
  // The current version of each ready document: the ONLY versions that may be searched.
  const docs = await DocumentModel.find({ userId: uid, currentVersionId: { $ne: null } }, { name: 1, currentVersionId: 1 }).lean();
  if (docs.length === 0) return [];
  const versionIds = docs.map((d) => d.currentVersionId as Types.ObjectId);
  const names = new Map(docs.map((d) => [String(d._id), d.name]));
  const allowedVersions = new Set(versionIds.map(String));

  const [queryVector] = await embedTexts([question], "RETRIEVAL_QUERY");

  const [vectorHits, keywordHits] = await Promise.all([
    Chunk.aggregate<RawHit>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX,
          path: "embedding",
          queryVector,
          numCandidates: CANDIDATES * 10,
          limit: CANDIDATES,
          filter: { userId: uid, versionId: { $in: versionIds } },
        },
      },
      { $project: { embedding: 0, score: { $meta: "vectorSearchScore" } } },
    ]),
    Chunk.aggregate<RawHit>([
      {
        $search: {
          index: TEXT_INDEX,
          compound: {
            must: [{ text: { query: question, path: "content" } }],
            filter: [
              { equals: { path: "userId", value: uid } },
              { in: { path: "versionId", value: versionIds } },
            ],
          },
        },
      },
      { $limit: CANDIDATES },
      { $project: { embedding: 0, score: { $meta: "searchScore" } } },
    ]).catch((err) => {
      // Keyword search is an enhancement: if its index is still building, fall back to vector-only.
      console.warn("[retrieve] keyword search unavailable:", err instanceof Error ? err.message : err);
      return [] as RawHit[];
    }),
  ]);

  const merged = new Map<string, { hit: RawHit; score: number; vectorScore: number | null }>();
  const add = (hits: RawHit[], isVector: boolean) =>
    hits.forEach((hit, rank) => {
      const key = String(hit._id);
      const entry = merged.get(key) ?? { hit, score: 0, vectorScore: null };
      entry.score += 1 / (RRF_K + rank + 1);
      if (isVector) entry.vectorScore = hit.score;
      merged.set(key, entry);
    });
  add(vectorHits, true);
  add(keywordHits, false);

  return (
    [...merged.values()]
      // Defence in depth: re-check ownership and version even though the search already filtered.
      .filter(({ hit }) => String(hit.userId) === userId && allowedVersions.has(String(hit.versionId)))
      .sort((a, b) => b.score - a.score)
      .slice(0, FINAL_K)
      .map(({ hit, score, vectorScore }) => ({
        chunkId: hit._id,
        documentId: hit.documentId,
        documentName: names.get(String(hit.documentId)) ?? "Document",
        page: hit.page,
        content: hit.content,
        isTable: hit.isTable,
        vectorScore,
        score,
      }))
  );
}
