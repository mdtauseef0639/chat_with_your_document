import { config } from "./config";
import { createApp } from "./app";
import { connectDb } from "./db";
import { ensureSearchIndexes } from "./search/indexes";
import { startWorker } from "./ingest/worker";

async function main() {
  await connectDb();
  // Non-fatal: on some hosted tiers indexes must be created in the Atlas UI instead (see README).
  // Uploads still work without them; questions fail until they exist.
  await ensureSearchIndexes().catch((err) =>
    console.error("[search] could not create search indexes automatically:", err instanceof Error ? err.message : err),
  );
  startWorker();
  const app = createApp();
  app.listen(config.PORT, () => {
    console.log(`API listening on http://localhost:${config.PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start API:", err);
  process.exit(1);
});
