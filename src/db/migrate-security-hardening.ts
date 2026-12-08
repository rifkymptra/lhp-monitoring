import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

  // 1. Tambah kolom token_version pada tabel users (untuk pencabutan sesi saat ganti password/role)
  await sql`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS token_version integer DEFAULT 1 NOT NULL
  `;

  // 2. Buat tabel audit_logs untuk pencatatan aktivitas penting Admin & sistem
  await sql`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
      actor_username varchar(64) NOT NULL,
      action varchar(64) NOT NULL,
      target_type varchar(40) NOT NULL,
      target_id varchar(80),
      details jsonb,
      ip_address varchar(64),
      created_at timestamp with time zone DEFAULT now() NOT NULL
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_id)
  `;

  // 3. Migrasikan URL media lama (tanda tangan & foto) ke proxy terautentikasi /api/media/...
  const updatedSigs = await sql`
    UPDATE users
    SET signature_url = '/api/media/' || signature_path
    WHERE signature_path IS NOT NULL
      AND signature_path ~ '^(signatures|lhp-photos)/[A-Za-z0-9._-]+$'
      AND (signature_url IS NULL OR signature_url NOT LIKE '/api/media/%')
    RETURNING id
  `;

  const updatedLhpPhotos = await sql`
    UPDATE lhp_photos
    SET image_url = '/api/media/' || storage_path
    WHERE storage_path IS NOT NULL
      AND storage_path ~ '^(signatures|lhp-photos)/[A-Za-z0-9._-]+$'
      AND image_url NOT LIKE '/api/media/%'
    RETURNING id
  `;

  const updatedFieldPhotos = await sql`
    UPDATE field_photos
    SET image_url = '/api/media/' || storage_path
    WHERE storage_path IS NOT NULL
      AND storage_path ~ '^(signatures|lhp-photos)/[A-Za-z0-9._-]+$'
      AND image_url NOT LIKE '/api/media/%'
    RETURNING id
  `;

  console.log(
    `Migrasi keamanan selesai! (signature=${updatedSigs.length}, lhp_photos=${updatedLhpPhotos.length}, field_photos=${updatedFieldPhotos.length} dipindahkan ke /api/media/)`
  );
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
