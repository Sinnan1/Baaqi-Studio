import path from "node:path";
import { loadEnv } from "./load-env";

loadEnv();

/**
 * Starts an embedded Postgres cluster on localhost for development when you
 * don't have Docker/Postgres running. Data lives in .data/pg and survives
 * restarts. Production uses any hosted Postgres via DATABASE_URL.
 */
async function main() {
  const port = Number(process.env.LOCAL_PG_PORT || 5433);
  const { default: EmbeddedPostgres } = await import("embedded-postgres");

  const pg = new EmbeddedPostgres({
    databaseDir: path.resolve(process.cwd(), ".data", "pg"),
    user: "postgres",
    password: "postgres",
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
    // Windows defaults initdb to WIN1252; force UTF8 so Urdu names and
    // currency/typographic characters round-trip correctly.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });

  const fresh = !process.env.LOCAL_PG_REUSE;
  try {
    if (fresh) {
      await pg.initialise();
    }
    await pg.start();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/already|exists|initiali[sz]ed/i.test(message)) {
      await pg.start();
    } else {
      throw error;
    }
  }

  try {
    await pg.createDatabase("baaqi");
  } catch {
    // database already exists
  }

  console.log(`\nLocal Postgres ready on port ${port}.`);
  console.log(`DATABASE_URL="postgresql://postgres:postgres@localhost:${port}/baaqi?schema=public"`);
  console.log("Leave this process running. Press Ctrl+C to stop.\n");

  const stop = async () => {
    try {
      await pg.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((error) => {
  console.error("Failed to start local Postgres:", error);
  process.exit(1);
});
