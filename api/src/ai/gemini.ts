import { GoogleGenAI, ApiError, ThinkingLevel } from "@google/genai";
import { config } from "../config";

let client: GoogleGenAI | null = null;

export function gemini(): GoogleGenAI {
  if (!config.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
  client ??= new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
  return client;
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Retries rate-limit (429) and transient server errors with exponential backoff.
 * The free tier has low requests-per-minute limits, so 429s are expected on big documents.
 */
export async function withRetry<T>(label: string, fn: () => Promise<T>, maxAttempts = 6): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      if (!status || !RETRYABLE.has(status) || attempt >= maxAttempts) throw err;
      const delay = Math.min(60_000, 2_000 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 1000);
      console.warn(`[gemini] ${label}: HTTP ${status}, retry ${attempt}/${maxAttempts - 1} in ${Math.round(delay / 1000)}s`);
      await sleep(delay);
    }
  }
}

/**
 * Minimal "thinking" for mechanical tasks (transcription): much faster, same quality.
 * 2.5-series models use a token budget; 3.x models use a thinking level.
 */
export function noThinking(model: string) {
  if (model.startsWith("gemini-2.5")) return { thinkingConfig: { thinkingBudget: 0 } };
  if (/^gemini-[3-9]/.test(model)) return { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } };
  return {};
}

type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
const EMBED_BATCH = 100;

/** Embeds texts in batches. Document chunks and user questions use different task types. */
export async function embedTexts(texts: string[], taskType: EmbedTask): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const batch = texts.slice(i, i + EMBED_BATCH);
    const res = await withRetry("embed", () =>
      gemini().models.embedContent({
        model: config.GEMINI_EMBED_MODEL,
        contents: batch,
        config: { taskType, outputDimensionality: config.EMBED_DIMENSIONS },
      }),
    );
    const vectors = res.embeddings?.map((e) => e.values ?? []) ?? [];
    if (vectors.length !== batch.length || vectors.some((v) => v.length !== config.EMBED_DIMENSIONS)) {
      throw new Error(`Embedding API returned ${vectors.length} vectors for ${batch.length} texts`);
    }
    out.push(...vectors);
  }
  return out;
}
