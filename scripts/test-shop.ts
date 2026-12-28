import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const resolveModule = createRequire(path.join(root, "package.json")).resolve;
const home = path.join(root, ".data", "test-shop");
const port = 55439;
const origin = "http://127.0.0.1:3101";
const secret = () => randomBytes(32).toString("hex");
const marker = ".baaqi-test-snapshot";

async function removeSnapshot(site: string) {
  if (path.dirname(site) !== home || !/^site-\w{6}$/.test(path.basename(site))) return;
  if (await realpath(site) !== site || !existsSync(path.join(site, marker))) return;
  await rm(site, { recursive: true, maxRetries: 3 });
}

// Do not let shell overrides silently change any test destination.
function rejectOverrides(env: Record<string, string | undefined>) {
  for (const key of Object.keys(env)) {
    if (/^(DATABASE_URL|DIRECT_URL|POSTGRES_|PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|STORAGE_DRIVER|LOCAL_STORAGE_DIR|B2_|R2_|SAFEPAY_|RAAST_|SMTP_|MAIL_|RESEND_|NEXT_PUBLIC_)/i.test(key)) {
      throw new Error(`Refusing test shop with inherited ${key}. Clear this shell override first.`);
    }
  }
}

async function run(args: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: "inherit" });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0 || signal === "SIGINT") resolve();
      else reject(new Error(`${args[0]} stopped (${signal ?? code})`));
    });
  });
}

async function checkUpload(testOrders: boolean) {
  const { POST } = await import("../src/app/api/uploads/route");
  const { prisma } = await import("../src/lib/db");
  const { getStorageDriver, readObjectBuffer, deleteObject } = await import("../src/lib/storage");
  const { verifyUploadToken } = await import("../src/lib/auth");
  try {
    assert.equal(getStorageDriver(), "local");
    const image = await sharp({
      create: { width: 360, height: 240, channels: 3, background: "#842932" },
    }).png().toBuffer();
    const form = new FormData();
    form.set("photo", new Blob([new Uint8Array(image)], { type: "image/png" }), "synthetic.png");
    const response = await POST(new Request(origin + "/api/uploads", { method: "POST", body: form }));
    assert.equal(response.status, 200);
    const { upload } = await response.json();
    const row = await prisma.uploadedArtwork.findUniqueOrThrow({ where: { id: upload.id } });
    const token = new URL(upload.previewUrl, origin).searchParams.get("token");
    assert.ok(verifyUploadToken(row.id, token));
    const bytes = await readObjectBuffer(row.key);
    assert.ok(bytes && bytes.length === row.bytes);
    const meta = await sharp(bytes).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [360, 240, "jpeg"]);
    assert.deepEqual(bytes, await readFile(path.join(home, "media", row.key)));
    console.log("PASS: synthetic upload, signed preview token, database and local media readback.");
    try {
      if (testOrders) {
        const { checkOrderCrops } = await import("./check-order-crops");
        assert.ok(token);
        await checkOrderCrops(row.id, token);
      }
    } finally {
      await prisma.uploadedArtwork.delete({ where: { id: row.id } });
      await deleteObject(row.key);
      if (row.thumbKey) await deleteObject(row.thumbKey);
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  rejectOverrides(process.env);
  for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "STORAGE_DRIVER", "LOCAL_STORAGE_DIR", "SAFEPAY_SECRET_KEY", "SMTP_HOST"]) {
    assert.throws(() => rejectOverrides({ [key]: "unexpected" }), /Refusing test shop/);
  }
  console.log("PASS: conflicting environment settings rejected.");
  const serve = process.argv[2] === "--serve";
  assert.ok(!process.argv[2] || serve, "Only --serve is supported");
  await mkdir(home, { recursive: true });
  assert.equal(await realpath(home), path.join(await realpath(root), ".data", "test-shop"));
  for (const dir of ["media", "inbox", "pg"]) {
    const target = path.join(home, dir);
    await mkdir(target, { recursive: true });
    assert.equal(await realpath(target), target);
  }
  const credentials = path.join(home, "credentials.json");
  if (!existsSync(credentials)) {
    await writeFile(credentials, JSON.stringify({ db: secret(), session: secret(), admin: secret() }),
      { flag: "wx", mode: 0o600 });
  }
  const keys = JSON.parse(await readFile(credentials, "utf8"));
  for (const key of [keys.db, keys.session, keys.admin]) assert.match(key, /^[a-f0-9]{64}$/);
  const url = `postgresql://shop_test:${keys.db}@127.0.0.1:${port}/baaqi_test`;
  // Child processes run outside the repo's .env directory with only OS settings.
  const env: NodeJS.ProcessEnv = { NODE_ENV: serve ? "development" : "test" };
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|USERPROFILE|LOCALAPPDATA|APPDATA|LANG)$/i.test(key)) env[key] = value;
  }
  Object.assign(env, {
    DATABASE_URL: url, DATABASE_URL_UNPOOLED: url,
    STORAGE_DRIVER: "local", LOCAL_STORAGE_DIR: path.join(home, "media"),
    SESSION_SECRET: keys.session, ADMIN_EMAIL: "admin@shop.invalid", ADMIN_PASSWORD: keys.admin,
    NEXT_PUBLIC_SITE_URL: origin, NEXT_PUBLIC_SUPPORT_EMAIL: "support@shop.invalid",
    MAIL_TRANSPORT: "file", MAIL_INBOX_DIR: path.join(home, "inbox"),
    SAFEPAY_ENVIRONMENT: "sandbox", SAFEPAY_PUBLIC_KEY: "", SAFEPAY_SECRET_KEY: "",
    SAFEPAY_WEBHOOK_SECRET: "", RAAST_ACCOUNT_TITLE: "TEST ONLY",
    PAYMENT_INSTRUCTIONS: "Test shop. Do not send money.", NEXT_TELEMETRY_DISABLED: "1",
  });
  Object.assign(process.env, env);
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dbDir = path.join(home, "pg");
  const pg = new EmbeddedPostgres({
    databaseDir: dbDir, port, user: "shop_test", password: keys.db,
    persistent: true, authMethod: "scram-sha-256", autoRehydrateSymlinks: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
  });
  if (!existsSync(path.join(dbDir, "PG_VERSION"))) await pg.initialise();
  await pg.start();
  let site: string | undefined;
  try {
    const client = pg.getPgClient("postgres", "127.0.0.1");
    await client.connect();
    try {
      const result = await client.query("SHOW data_directory");
      assert.equal(await realpath(result.rows[0].data_directory), dbDir);
      const found = await client.query("SELECT 1 FROM pg_database WHERE datname = 'baaqi_test'");
      if (!found.rowCount) await client.query("CREATE DATABASE baaqi_test");
    } finally {
      await client.end();
    }

    // Only bundled source and public fixtures enter the snapshot. No .env,
    // live storage, production cache or local customer files are copied.
    // On Windows, Ctrl+C can terminate the launcher before finally runs.
    // Only the process owning the test cluster may retire marked snapshots.
    for (const name of await readdir(home)) {
      if (name.startsWith("site-")) await removeSnapshot(path.join(home, name));
    }
    const snapshot = await mkdtemp(path.join(home, "site-"));
    site = snapshot;
    await writeFile(path.join(site, marker), "Generated by scripts/test-shop.ts\n");
    const copy = (name: string) => cp(path.join(root, name), path.join(snapshot, name), { recursive: true });
    // Prisma searches upwards for the nearest package.json and its .env.
    await writeFile(path.join(site, "package.json"), '{"name":"baaqi-test-shop","private":true}');
    await copy("prisma/schema.prisma");
    await copy("prisma/migrations");
    await run([resolveModule("prisma/build/index.js"), "migrate", "deploy"], site, env);
    const seeded = path.join(home, "seeded");
    if (!existsSync(seeded) || serve) await copy("public");
    if (!existsSync(seeded)) {
      await run(["--conditions=react-server", "--import", "tsx", path.join(root, "prisma/seed.ts")], site, env);
      await writeFile(seeded, "example catalog only\n");
    }
    await checkUpload(!serve);
    if (serve) {
      for (const file of ["src", "package.json", "tsconfig.json", "next.config.ts"]) await copy(file);
      console.log(`Test shop snapshot at ${origin}. Restart to refresh source changes.`);
      // The terminal delivers Ctrl+C to Next as well. Wait for it to close
      // before shutting down the database and removing the snapshot.
      const interrupted = () => {};
      process.on("SIGINT", interrupted);
      try {
        await run([resolveModule("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "3101"], site, env);
      } finally {
        process.off("SIGINT", interrupted);
      }
    }
  } finally {
    await pg.stop();
    if (site) await removeSnapshot(site);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
