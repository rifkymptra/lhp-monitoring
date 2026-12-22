import * as dotenv from "dotenv";
import postgres from "postgres";
import { resolvePhotoLocationLabel } from "../lib/reverse-geocode";

dotenv.config({ path: ".env.local" });
dotenv.config();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

  await sql`
    ALTER TABLE field_photos
    ADD COLUMN IF NOT EXISTS location_label text
  `;
  await sql`
    ALTER TABLE lhp_photos
    ADD COLUMN IF NOT EXISTS location_label text
  `;
  console.log("Kolom location_label pada field_photos & lhp_photos siap!");

  // Backfill foto lama yang sudah punya GPS valid namun belum punya location_label
  const pendingField = await sql<
    Array<{
      id: string;
      latitude: number;
      longitude: number;
      accuracy_meters: number | null;
    }>
  >`
    SELECT id, latitude, longitude, accuracy_meters
    FROM field_photos
    WHERE location_label IS NULL
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
      AND (accuracy_meters IS NULL OR accuracy_meters <= 500)
    LIMIT 100
  `;

  let filledField = 0;
  for (const row of pendingField) {
    const label = await resolvePhotoLocationLabel(
      row.latitude,
      row.longitude,
      row.accuracy_meters
    );
    if (label) {
      await sql`
        UPDATE field_photos
        SET location_label = ${label}
        WHERE id = ${row.id}
      `;
      filledField++;
    }
    await sleep(1100);
  }

  const pendingLhp = await sql<
    Array<{
      id: string;
      latitude: number;
      longitude: number;
      accuracy_meters: number | null;
    }>
  >`
    SELECT id, latitude, longitude, accuracy_meters
    FROM lhp_photos
    WHERE location_label IS NULL
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
      AND (accuracy_meters IS NULL OR accuracy_meters <= 500)
    LIMIT 100
  `;

  let filledLhp = 0;
  for (const row of pendingLhp) {
    const label = await resolvePhotoLocationLabel(
      row.latitude,
      row.longitude,
      row.accuracy_meters
    );
    if (label) {
      await sql`
        UPDATE lhp_photos
        SET location_label = ${label}
        WHERE id = ${row.id}
      `;
      filledLhp++;
    }
    await sleep(1100);
  }

  console.log(
    `Backfill selesai: field_photos=${filledField}/${pendingField.length}, lhp_photos=${filledLhp}/${pendingLhp.length}`
  );

  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
