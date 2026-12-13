import { config } from "./config";
import { createApp } from "./app";
import { connectDb } from "./db";

async function main() {
  await connectDb();
  const app = createApp();
  app.listen(config.PORT, () => {
    console.log(`API listening on http://localhost:${config.PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start API:", err);
  process.exit(1);
});
