import "dotenv/config";
import * as dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "./index";
import { users, teams, teamMembers } from "./schema";

dotenv.config({ path: ".env.local" });

async function seed() {
  console.log("Memulai seeding database SIPANDU...");

  const adminUsername = process.env.SEED_ADMIN_USERNAME || "admin";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "AdminSipandu2026!";
  const adminName = process.env.SEED_ADMIN_NAME || "Administrator SIPANDU";

  // 1. Seed Admin User
  const existingAdmin = await db
    .select()
    .from(users)
    .where(eq(users.username, adminUsername))
    .limit(1);

  let adminId: string;
  if (existingAdmin.length === 0) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const [inserted] = await db
      .insert(users)
      .values({
        username: adminUsername,
        passwordHash,
        name: adminName,
        jabatan: "Administrator Sistem",
        role: "ADMIN",
        isActive: true,
      })
      .returning({ id: users.id });
    adminId = inserted.id;
    console.log(`Admin dibuat -> username: ${adminUsername}, password: ${adminPassword}`);
  } else {
    adminId = existingAdmin[0].id;
    console.log(`Admin '${adminUsername}' sudah ada.`);
  }

  // 2. Seed Default Teams (SPKRT & SE2026)
  const defaultTeams = [
    {
      code: "SPKRT",
      name: "Survei Pola Konsumsi Rumah Tangga (SPKRT)",
      defaultPerihal:
        "Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan Survei Pola Konsumsi Rumah Tangga (SPKRT)",
      description: "Tim kegiatan Survei Pola Konsumsi Rumah Tangga",
      color: "#0284c7",
    },
    {
      code: "SE2026",
      name: "Task Force Sensus Ekonomi 2026 (SE2026)",
      defaultPerihal:
        "Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan SE2026",
      description: "Tim kegiatan Task Force & Lapangan SE2026",
      color: "#d97706",
    },
  ];

  for (const t of defaultTeams) {
    const existing = await db
      .select()
      .from(teams)
      .where(eq(teams.code, t.code))
      .limit(1);

    if (existing.length === 0) {
      const [created] = await db.insert(teams).values(t).returning();
      await db
        .insert(teamMembers)
        .values({
          teamId: created.id,
          userId: adminId,
          teamRole: "LEADER",
        })
        .onConflictDoNothing();
      console.log(`Tim dibuat -> ${t.code}: ${t.name}`);
    } else {
      console.log(`Tim '${t.code}' sudah ada.`);
    }
  }

  console.log("Seeding selesai!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
