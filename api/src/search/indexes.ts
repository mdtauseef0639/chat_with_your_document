import mongoose from "mongoose";
import { config } from "../config";

export const VECTOR_INDEX = "chunk_vectors";
export const TEXT_INDEX = "chunk_text";

/**
 * Creates the Atlas Search indexes on `chunks` if they don't exist yet, so `docker compose up`
 * needs no manual setup. userId and versionId are *filter fields*: the search itself is restricted
 * to one user's current versions, instead of filtering results afterwards.
 */
export async function ensureSearchIndexes() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB not connected");

  if (!(await db.listCollections({ name: "chunks" }).hasNext())) await db.createCollection("chunks");
  const chunks = db.collection("chunks");
  const existing = new Set((await chunks.listSearchIndexes().toArray()).map((i) => i.name as string));

  if (!existing.has(VECTOR_INDEX)) {
    await chunks.createSearchIndex({
      name: VECTOR_INDEX,
      type: "vectorSearch",
      definition: {
        fields: [
          { type: "vector", path: "embedding", numDimensions: config.EMBED_DIMENSIONS, similarity: "cosine" },
          { type: "filter", path: "userId" },
          { type: "filter", path: "versionId" },
        ],
      },
    });
    console.log(`[search] created ${VECTOR_INDEX}`);
  }

  if (!existing.has(TEXT_INDEX)) {
    await chunks.createSearchIndex({
      name: TEXT_INDEX,
      type: "search",
      definition: {
        mappings: {
          dynamic: false,
          fields: {
            content: { type: "string", analyzer: "lucene.standard" },
            userId: { type: "objectId" },
            versionId: { type: "objectId" },
          },
        },
      },
    });
    console.log(`[search] created ${TEXT_INDEX}`);
  }
}
