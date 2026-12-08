import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });
  await sql`
    ALTER TABLE teams
    ADD COLUMN IF NOT EXISTS form_schema jsonb
  `;
  console.log("Kolom teams.form_schema siap digunakan untuk Form Builder!");
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
