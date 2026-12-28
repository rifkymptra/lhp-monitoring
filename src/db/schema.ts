import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  date,
  doublePrecision,
  integer,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const userRoleEnum = pgEnum("user_role", [
  "ADMIN",
  "PIMPINAN",
  "PEGAWAI",
]);

export const teamRoleEnum = pgEnum("team_role", ["LEADER", "MEMBER"]);

export const lhpStatusEnum = pgEnum("lhp_status", ["DRAFT", "FINAL"]);

export const photoSourceEnum = pgEnum("photo_source", [
  "LIVE_CAMERA",
  "UPLOAD",
]);

export const gpsStatusEnum = pgEnum("gps_status", [
  "VERIFIED",
  "DATE_MISMATCH",
  "NO_GPS",
]);

export const blockScopeEnum = pgEnum("block_scope", [
  "GLOBAL",
  "TEAM",
  "USER",
]);

export const blockTypeEnum = pgEnum("block_type", [
  "FULL_BLOCK",
  "TEAM_ONLY",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: varchar("name", { length: 150 }).notNull(),
  nip: varchar("nip", { length: 40 }),
  jabatan: varchar("jabatan", { length: 120 }),
  role: userRoleEnum("role").default("PEGAWAI").notNull(),
  signatureUrl: text("signature_url"),
  signaturePath: text("signature_path"),
  isActive: boolean("is_active").default(true).notNull(),
  tokenVersion: integer("token_version").default(1).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const formTemplates = pgTable("form_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  description: text("description"),
  schema: jsonb("schema").notNull(),
  createdById: uuid("created_by_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    name: varchar("name", { length: 150 }).notNull(),
    defaultPerihal: text("default_perihal").notNull(),
    description: text("description"),
    color: varchar("color", { length: 20 }).default("#2563eb").notNull(),
    formType: varchar("form_type", { length: 40 }).default("STANDARD").notNull(),
    formTemplateId: uuid("form_template_id").references(() => formTemplates.id, {
      onDelete: "set null",
    }),
    formSchema: jsonb("form_schema"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("teams_form_template_idx").on(table.formTemplateId)]
);

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamRole: teamRoleEnum("team_role").default("MEMBER").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("team_members_team_user_idx").on(table.teamId, table.userId),
    index("team_members_user_idx").on(table.userId),
  ]
);

export const lhps = pgTable(
  "lhps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    taskDate: date("task_date", { mode: "string" }).notNull(),
    destination: varchar("destination", { length: 255 }).notNull(),
    perihal: text("perihal").notNull(),
    reportContent: text("report_content").default("").notNull(),
    formData: jsonb("form_data"),
    status: lhpStatusEnum("status").default("DRAFT").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("lhps_user_task_date_unique").on(table.userId, table.taskDate),
    index("lhps_team_date_idx").on(table.teamId, table.taskDate),
    index("lhps_task_date_idx").on(table.taskDate),
  ]
);

export const lhpPhotos = pgTable(
  "lhp_photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lhpId: uuid("lhp_id")
      .notNull()
      .references(() => lhps.id, { onDelete: "cascade" }),
    imageUrl: text("image_url").notNull(),
    storagePath: text("storage_path").notNull(),
    caption: varchar("caption", { length: 255 }),
    source: photoSourceEnum("source").default("UPLOAD").notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    accuracyMeters: doublePrecision("accuracy_meters"),
    locationLabel: text("location_label"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    exifDevice: varchar("exif_device", { length: 150 }),
    gpsStatus: gpsStatusEnum("gps_status").default("NO_GPS").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("lhp_photos_lhp_idx").on(table.lhpId),
    index("lhp_photos_storage_path_idx").on(table.storagePath),
  ]
);

export const fieldPhotos = pgTable(
  "field_photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    imageUrl: text("image_url").notNull(),
    storagePath: text("storage_path").notNull(),
    note: varchar("note", { length: 255 }),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    accuracyMeters: doublePrecision("accuracy_meters"),
    locationLabel: text("location_label"),
    capturedAt: timestamp("captured_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    exifDevice: varchar("exif_device", { length: 150 }),
    usedInLhpId: uuid("used_in_lhp_id").references(() => lhps.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("field_photos_user_captured_idx").on(table.userId, table.capturedAt),
    index("field_photos_storage_path_idx").on(table.storagePath),
  ]
);

export const calendarBlocks = pgTable(
  "calendar_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 180 }).notNull(),
    reason: text("reason"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    scope: blockScopeEnum("scope").default("GLOBAL").notNull(),
    blockType: blockTypeEnum("block_type").default("FULL_BLOCK").notNull(),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    targetUserId: uuid("target_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("calendar_blocks_dates_idx").on(table.startDate, table.endDate),
  ]
);

export const calendarBlockUsers = pgTable(
  "calendar_block_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    blockId: uuid("block_id")
      .notNull()
      .references(() => calendarBlocks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("calendar_block_users_block_user_idx").on(
      table.blockId,
      table.userId
    ),
    index("calendar_block_users_user_idx").on(table.userId),
  ]
);

/**
 * Alokasi Rentang Kegiatan oleh Ketua Tim / Admin
 * Contoh: KSA rentang 24-30 Jan (target 1 LHP), atau kegiatan lain (target 1, 2, 3+ LHP).
 */
export const teamAllocations = pgTable(
  "team_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    targetCount: integer("target_count").default(1).notNull(),
    note: text("note"),
    applyToAllMembers: boolean("apply_to_all_members").default(true).notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("team_allocations_team_dates_idx").on(
      table.teamId,
      table.startDate,
      table.endDate
    ),
    index("team_allocations_dates_idx").on(table.startDate, table.endDate),
  ]
);

export const teamAllocationUsers = pgTable(
  "team_allocation_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    allocationId: uuid("allocation_id")
      .notNull()
      .references(() => teamAllocations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("team_allocation_users_alloc_user_idx").on(
      table.allocationId,
      table.userId
    ),
    index("team_allocation_users_user_idx").on(table.userId),
  ]
);

/**
 * Penanda / Rencana Tanggal Spesifik (1 hari = maks. 1 tanda per pegawai).
 * Dapat dibuat sendiri oleh pegawai maupun ditetapkan oleh Ketua Tim / Admin.
 * Otomatis terhapus/terkonversi saat LHP dibuat pada tanggal tersebut.
 */
export const calendarPlans = pgTable(
  "calendar_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    planDate: date("plan_date", { mode: "string" }).notNull(),
    note: varchar("note", { length: 255 }),
    allocationId: uuid("allocation_id").references(() => teamAllocations.id, {
      onDelete: "set null",
    }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("calendar_plans_user_date_unique").on(
      table.userId,
      table.planDate
    ),
    index("calendar_plans_team_date_idx").on(table.teamId, table.planDate),
    index("calendar_plans_date_idx").on(table.planDate),
  ]
);

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorUsername: varchar("actor_username", { length: 64 }).notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    targetType: varchar("target_type", { length: 40 }).notNull(),
    targetId: varchar("target_id", { length: 80 }),
    details: jsonb("details"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_logs_created_at_idx").on(table.createdAt),
    index("audit_logs_actor_idx").on(table.actorId),
  ]
);

export const loginAttempts = pgTable("login_attempts", {
  key: varchar("key", { length: 160 }).primaryKey(),
  attempts: integer("attempts").default(0).notNull(),
  windowStart: timestamp("window_start", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  teamMemberships: many(teamMembers),
  lhps: many(lhps),
  targetedBlocks: many(calendarBlocks, { relationName: "targetUser" }),
}));

export const teamsRelations = relations(teams, ({ many }) => ({
  members: many(teamMembers),
  lhps: many(lhps),
  blocks: many(calendarBlocks),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, {
    fields: [teamMembers.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [teamMembers.userId],
    references: [users.id],
  }),
}));

export const lhpsRelations = relations(lhps, ({ one, many }) => ({
  user: one(users, {
    fields: [lhps.userId],
    references: [users.id],
  }),
  team: one(teams, {
    fields: [lhps.teamId],
    references: [teams.id],
  }),
  photos: many(lhpPhotos),
}));

export const lhpPhotosRelations = relations(lhpPhotos, ({ one }) => ({
  lhp: one(lhps, {
    fields: [lhpPhotos.lhpId],
    references: [lhps.id],
  }),
}));

export const calendarBlocksRelations = relations(
  calendarBlocks,
  ({ one, many }) => ({
    team: one(teams, {
      fields: [calendarBlocks.teamId],
      references: [teams.id],
    }),
    targetUser: one(users, {
      fields: [calendarBlocks.targetUserId],
      references: [users.id],
      relationName: "targetUser",
    }),
    targetUsers: many(calendarBlockUsers),
    createdBy: one(users, {
      fields: [calendarBlocks.createdById],
      references: [users.id],
      relationName: "createdBy",
    }),
  })
);

export const calendarBlockUsersRelations = relations(
  calendarBlockUsers,
  ({ one }) => ({
    block: one(calendarBlocks, {
      fields: [calendarBlockUsers.blockId],
      references: [calendarBlocks.id],
    }),
    user: one(users, {
      fields: [calendarBlockUsers.userId],
      references: [users.id],
    }),
  })
);

export type User = typeof users.$inferSelect;
export type FormTemplate = typeof formTemplates.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type TeamMember = typeof teamMembers.$inferSelect;
export type Lhp = typeof lhps.$inferSelect;
export type LhpPhoto = typeof lhpPhotos.$inferSelect;
export type FieldPhoto = typeof fieldPhotos.$inferSelect;
export type CalendarBlock = typeof calendarBlocks.$inferSelect;
export type TeamAllocation = typeof teamAllocations.$inferSelect;
export type TeamAllocationUser = typeof teamAllocationUsers.$inferSelect;
export type CalendarPlan = typeof calendarPlans.$inferSelect;
