import { ApiError } from "@google/genai";
import { DocVersion, type DocVersionDoc } from "../models/DocVersion";
import { DocumentModel } from "../models/Document";
import { describeFailure, discardVersion, processVersion, UserFacingError } from "./process";

const POLL_MS = 2_000;
const MAX_ATTEMPTS = 3;
// A job "processing" for longer than this is assumed abandoned (e.g. the server restarted mid-job).
const STALE_LOCK_MS = 15 * 60 * 1000;

let running = false;

/**
 * Background worker: takes the oldest pending version, processes it, repeats.
 * The queue is the DocVersion collection, so jobs survive restarts. Claiming is a single atomic
 * findOneAndUpdate, so several API instances could run workers without processing a job twice.
 */
export function startWorker() {
  if (running) return;
  running = true;
  void loop();
  console.log("[worker] started");
}

async function loop() {
  while (running) {
    let job: DocVersionDoc | null = null;
    try {
      job = await claimNext();
      if (!job) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        continue;
      }
      await processVersion(job);
    } catch (err) {
      if (job) await handleFailure(job, err);
      else {
        console.error("[worker] loop error:", err);
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    }
  }
}

async function claimNext(): Promise<DocVersionDoc | null> {
  const now = new Date();
  return DocVersion.findOneAndUpdate(
    {
      $or: [
        { status: "pending", runAfter: { $lte: now } },
        { status: "processing", lockedAt: { $lt: new Date(now.getTime() - STALE_LOCK_MS) } },
      ],
    },
    { $set: { status: "processing", lockedAt: now }, $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, new: true },
  ).lean<DocVersionDoc>();
}

async function handleFailure(job: DocVersionDoc, err: unknown) {
  console.error(`[worker] doc ${job.documentId} v${job.versionNumber} attempt ${job.attempts} failed:`, err);
  // Document deleted while we were working on it: remove anything this job created, don't retry.
  if (!(await DocumentModel.exists({ _id: job.documentId }).catch(() => true))) {
    await discardVersion(job).catch((e) => console.error("[worker] cleanup after delete failed:", e));
    return;
  }
  // Retrying can't fix bad input, a missing/invalid key or a rejected file: fail those immediately.
  const unfixable = err instanceof UserFacingError || (err instanceof ApiError && [400, 401, 403, 404].includes(err.status));
  const permanent = unfixable || job.attempts >= MAX_ATTEMPTS;
  try {
    if (!permanent) {
      // Back off and retry later (30s, 60s...).
      await DocVersion.updateOne(
        { _id: job._id },
        { $set: { status: "pending", lockedAt: null, runAfter: new Date(Date.now() + 30_000 * job.attempts) } },
      );
      return;
    }
    const message = describeFailure(err);
    // Record the reason on the document, then remove the failed upload entirely (file + any chunks).
    const doc = await DocumentModel.findById(job.documentId);
    if (doc) {
      doc.lastError = `Version ${job.versionNumber} failed: ${message}`;
      if (!doc.currentVersionId) doc.status = "failed";
      await doc.save();
    }
    await discardVersion(job);
  } catch (cleanupErr) {
    console.error("[worker] failure handling error:", cleanupErr);
  }
}
