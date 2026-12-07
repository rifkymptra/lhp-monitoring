import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

  await sql`
    ALTER TABLE teams
    ADD COLUMN IF NOT EXISTS form_type varchar(40) DEFAULT 'STANDARD' NOT NULL
  `;

  await sql`
    ALTER TABLE lhps
    ADD COLUMN IF NOT EXISTS form_data jsonb
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS app_settings (
      key varchar(80) PRIMARY KEY NOT NULL,
      value text NOT NULL,
      updated_at timestamp with time zone DEFAULT now() NOT NULL
    )
  `;

  // Set default form_type = SPKRT_2027 untuk tim SPKRT yang sudah ada
  await sql`
    UPDATE teams
    SET form_type = 'SPKRT_2027'
    WHERE UPPER(code) LIKE '%SPKRT%'
  `;

  // Seed default Kepala BPS Kabupaten Garut sesuai Form Pengawasan SPKRT 2027
  const defaults: Array<[string, string]> = [
    ["head_office_title", "Kepala BPS Kabupaten Garut"],
    ["head_office_name", "Sidik Edi Sutopo, S.Si., M.Stat."],
    ["head_office_nip", "19770526 199912 1 001"],
  ];

  for (const [k, v] of defaults) {
    await sql`
      INSERT INTO app_settings (key, value)
      VALUES (${k}, ${v})
      ON CONFLICT (key) DO NOTHING
    `;
  }

  console.log("Migrasi SPKRT 2027 (form_type, form_data, app_settings) selesai!");
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
