import * as dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function run() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false });

  await sql`
    CREATE TABLE IF NOT EXISTS form_templates (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      name varchar(150) NOT NULL,
      description text,
      schema jsonb NOT NULL,
      created_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamp with time zone DEFAULT now() NOT NULL,
      updated_at timestamp with time zone DEFAULT now() NOT NULL
    )
  `;

  await sql`
    ALTER TABLE teams
    ADD COLUMN IF NOT EXISTS form_template_id uuid REFERENCES form_templates(id) ON DELETE SET NULL
  `;

  // Migrasi otomatis jika sebelumnya sudah ada tim dengan form_schema lama
  const legacyTeams = await sql`
    SELECT id, name, form_schema
    FROM teams
    WHERE form_schema IS NOT NULL AND form_template_id IS NULL
  `;

  for (const t of legacyTeams) {
    const [tpl] = await sql`
      INSERT INTO form_templates (name, description, schema)
      VALUES (${`Template ${t.name}`}, 'Dimigrasikan otomatis dari tim sebelumnya', ${t.form_schema})
      RETURNING id
    `;
    await sql`
      UPDATE teams
      SET form_template_id = ${tpl.id}, form_type = 'CUSTOM_BUILDER'
      WHERE id = ${t.id}
    `;
  }

  console.log(
    `Migrasi form_templates selesai! (${legacyTeams.length} template lama dimigrasikan)`
  );
  await sql.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
