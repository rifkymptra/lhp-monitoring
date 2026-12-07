import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });
  await sql`
    CREATE TABLE IF NOT EXISTS field_photos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      image_url text NOT NULL,
      storage_path text NOT NULL,
      note varchar(255),
      latitude double precision,
      longitude double precision,
      accuracy_meters double precision,
      captured_at timestamp with time zone DEFAULT now() NOT NULL,
      exif_device varchar(150),
      used_in_lhp_id uuid REFERENCES lhps(id) ON DELETE SET NULL,
      created_at timestamp with time zone DEFAULT now() NOT NULL
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS field_photos_user_captured_idx
    ON field_photos (user_id, captured_at DESC)
  `;
  console.log("Tabel field_photos (Bank Foto Lapangan) siap digunakan!");
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
