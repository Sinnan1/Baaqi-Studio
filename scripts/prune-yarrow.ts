import { loadEnv } from "./load-env";

async function main() {
  loadEnv();
  const { pruneArtwork } = await import("../src/lib/yarrow-artwork");
  let count = 0;
  for (;;) {
    const batch = await pruneArtwork();
    count += batch;
    if (batch < 100) break;
  }
  console.log("Expired Yarrow artwork deleted", count);
}

main().catch(() => {
  console.error("Yarrow cleanup failed");
  process.exitCode = 1;
});
