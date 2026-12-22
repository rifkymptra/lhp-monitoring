import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

  // 1. Tabel rate limiter login terdistribusi (serverless-safe)
  await sql`
    CREATE TABLE IF NOT EXISTS login_attempts (
      key varchar(160) PRIMARY KEY,
      attempts integer NOT NULL DEFAULT 0,
      window_start timestamptz NOT NULL DEFAULT now(),
      locked_until timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `;

  // 2. Index performa untuk query auth, media RBAC, dan template form
  await sql`
    CREATE INDEX IF NOT EXISTS team_members_user_idx
    ON team_members (user_id)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS lhp_photos_storage_path_idx
    ON lhp_photos (storage_path)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS field_photos_storage_path_idx
    ON field_photos (storage_path)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS teams_form_template_idx
    ON teams (form_template_id)
  `;

  console.log("Migrasi Audit Gelombang 1 & 2 (login_attempts + 4 index performa) selesai!");
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
