import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.join(process.cwd(), ".postgres-data");

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "password",
    port: 5432,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: (msg) => {
      if (process.env.DEBUG_PG) console.log("[PG]", msg);
    },
  });

  const isFirstRun = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (isFirstRun) {
    console.log("Initializing local PostgreSQL cluster at", dataDir);
    await pg.initialise();
  }

  console.log("Starting local PostgreSQL server on localhost:5432...");
  await pg.start();

  try {
    await pg.createDatabase("university_erp");
    console.log("Created database: university_erp");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes("already exists")) {
      console.log("Database check:", message);
    }
  }

  console.log("PostgreSQL is ready: postgresql://postgres:password@localhost:5432/university_erp");

  const shutdown = async () => {
    console.log("\nStopping local PostgreSQL server...");
    await pg.stop();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start embedded Postgres:", err);
  process.exit(1);
});
