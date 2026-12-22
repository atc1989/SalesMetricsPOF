// Builds a throwaway local Supabase workdir for the showcase branch and starts it.
// Never linked to a remote project, so `db push` from here cannot reach production.
//
//   node scripts/showcase/setup-db.mjs          build workdir, generate seed, start + reset
//   node scripts/showcase/setup-db.mjs --reset  rebuild and re-seed a running stack
//
// Layout: .showcase-db/supabase/{config.toml, migrations/, seed.sql}
//   migrations/00000000000000_source_schema.sql  <- schema-only dump of the source project (no rows)
//   migrations/*                                 <- copies of supabase/migrations
//   seed.sql                                     <- generated fake data (scripts/showcase/seed.ts)
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const work = join(root, ".showcase-db");
const supa = join(work, "supabase");
const schemaDump = join(root, "supabase-backups/salesmetrics-ui/schema/schema.sql");

if (!existsSync(schemaDump)) {
  console.error(`Missing ${schemaDump}. It is the schema-only dump of the source project.`);
  process.exit(1);
}

rmSync(join(supa, "migrations"), { recursive: true, force: true });
mkdirSync(join(supa, "migrations"), { recursive: true });

// Ports shifted by +1000 so this stack can run beside other local Supabase projects.
const config = readFileSync(join(root, "supabase/config.toml"), "utf8")
  .replace(/^project_id = ".*"$/m, 'project_id = "salesmetrics-showcase"')
  .replace(/\b543(\d\d)\b/g, "553$1")
  .replace(/^inspector_port = 8083$/m, "inspector_port = 8183");
writeFileSync(join(supa, "config.toml"), config);

const dump = readFileSync(schemaDump, "utf8");
if (/^(INSERT|COPY) /m.test(dump)) {
  console.error("Schema dump contains data rows. Refusing: only a schema-only dump may be used.");
  process.exit(1);
}
writeFileSync(join(supa, "migrations/00000000000000_source_schema.sql"), dump);
for (const file of readdirSync(join(root, "supabase/migrations"))) {
  if (file.endsWith(".sql")) cpSync(join(root, "supabase/migrations", file), join(supa, "migrations", file));
}

execSync(`npx tsx ${JSON.stringify(join(root, "scripts/showcase/seed.ts"))} ${JSON.stringify(join(supa, "seed.sql"))}`, {
  stdio: "inherit",
});

const run = (cmd) => execSync(`npx supabase ${cmd} --workdir ${JSON.stringify(work)}`, { stdio: "inherit", cwd: root });
if (!process.argv.includes("--reset")) run("start");
run("db reset");
run("status");
