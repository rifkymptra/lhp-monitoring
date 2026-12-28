import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import postgres from "postgres";

async function run() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL belum diatur di .env.local");
  }

  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS team_allocations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        title varchar(180) NOT NULL,
        start_date date NOT NULL,
        end_date date NOT NULL,
        target_count integer NOT NULL DEFAULT 1,
        note text,
        apply_to_all_members boolean NOT NULL DEFAULT true,
        created_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS team_allocations_team_dates_idx
      ON team_allocations (team_id, start_date, end_date);
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS team_allocations_dates_idx
      ON team_allocations (start_date, end_date);
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS team_allocation_users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        allocation_id uuid NOT NULL REFERENCES team_allocations(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS team_allocation_users_alloc_user_idx
      ON team_allocation_users (allocation_id, user_id);
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS team_allocation_users_user_idx
      ON team_allocation_users (user_id);
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS calendar_plans (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        plan_date date NOT NULL,
        note varchar(255),
        allocation_id uuid REFERENCES team_allocations(id) ON DELETE SET NULL,
        created_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS calendar_plans_user_date_unique
      ON calendar_plans (user_id, plan_date);
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS calendar_plans_team_date_idx
      ON calendar_plans (team_id, plan_date);
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS calendar_plans_date_idx
      ON calendar_plans (plan_date);
    `;

    console.log(
      "Migrasi selesai: tabel team_allocations, team_allocation_users, dan calendar_plans siap digunakan."
    );
  } finally {
    await sql.end();
  }
}

run().catch((err) => {
  console.error("Migrasi gagal:", err);
  process.exit(1);
});
