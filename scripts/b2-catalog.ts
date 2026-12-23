import fs from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "./load-env";
import { assertSafeKey, isCatalogKey, putObject, readObjectBuffer } from "../src/lib/storage";

// One-time import of the exact manifest used for the initial Neon transfer.
// Do not enumerate the storage root, which also contains customer files.
async function main() {
  loadEnv();
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !apply) throw new Error("Expected no arguments or --apply");
  const snapshot = JSON.parse(await fs.readFile(".data/baaqi-catalog-pre-neon.json", "utf8"));
  const assets: { key: string; mime: string; bytes: number }[] = snapshot.mediaAsset;
  if (!Array.isArray(assets) || !assets.length) throw new Error("Missing catalog manifest");
  const root = await fs.realpath(process.env.LOCAL_STORAGE_DIR || ".data/storage");
  const keys = new Set<string>();
  let bytes = 0;
  for (const { key, bytes: size } of assets) {
    assertSafeKey(key);
    if (!isCatalogKey(key) || keys.has(key)) throw new Error("Invalid catalog manifest");
    keys.add(key);
    const file = path.join(root, key);
    if (await fs.realpath(file) !== file || (await fs.stat(file)).size !== size) {
      throw new Error(`Check local file against catalog snapshot: ${key}`);
    }
    bytes += size;
    console.log(key);
  }
  console.log(`${keys.size} catalog files, ${bytes} bytes`);
  if (!apply) return console.log("Dry run only. No remote requests made.");
  // Only this process targets B2. The running app stays on its current driver.
  process.env.STORAGE_DRIVER = "b2";
  let copied = 0;
  for (const { key, mime } of assets) {
    const local = await fs.readFile(path.join(root, key));
    const existing = await readObjectBuffer(key);
    if (existing === null) {
      await putObject(key, local, mime);
      copied++;
    }
    const remote = existing ?? await readObjectBuffer(key);
    if (!remote?.equals(local)) throw new Error(`B2 content mismatch: ${key}. Stopping.`);
  }
  console.log(`Copied ${copied}, verified ${keys.size}. Local files unchanged.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
