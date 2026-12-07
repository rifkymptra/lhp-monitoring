import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });
  await sql`
    CREATE TABLE IF NOT EXISTS calendar_block_users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      block_id uuid NOT NULL REFERENCES calendar_blocks(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE
    )
  `;
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS calendar_block_users_block_user_idx
    ON calendar_block_users (block_id, user_id)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS calendar_block_users_user_idx
    ON calendar_block_users (user_id)
  `;
  await sql`
    INSERT INTO calendar_block_users (block_id, user_id)
    SELECT id, target_user_id FROM calendar_blocks
    WHERE target_user_id IS NOT NULL
    ON CONFLICT DO NOTHING
  `;
  console.log("Tabel calendar_block_users siap digunakan!");
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
