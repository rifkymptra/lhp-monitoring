import { NextResponse } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  calendarBlocks,
  calendarBlockUsers,
  formTemplates,
  teamMembers,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getOfficeHeadSettings } from "@/lib/settings";

/**
 * GET /api/admin/bootstrap
 * Endpoint konsolidasi tunggal untuk Panel Admin (menggantikan 5 request paralel terpisah).
 * Hanya 1x cek sesi + tanpa duplikasi query team_members sehingga jauh lebih cepat & bebas pool starvation.
 */
export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const [
      allUsers,
      allTeams,
      allMemberships,
      blockRows,
      allTemplates,
      officeHead,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          username: users.username,
          name: users.name,
          nip: users.nip,
          jabatan: users.jabatan,
          role: users.role,
          signatureUrl: users.signatureUrl,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.name)),
      db
        .select({
          id: teams.id,
          code: teams.code,
          name: teams.name,
          defaultPerihal: teams.defaultPerihal,
          description: teams.description,
          color: teams.color,
          formType: teams.formType,
          formTemplateId: teams.formTemplateId,
          formTemplateName: formTemplates.name,
          linkedSchema: formTemplates.schema,
          legacySchema: teams.formSchema,
          isActive: teams.isActive,
          createdAt: teams.createdAt,
          updatedAt: teams.updatedAt,
        })
        .from(teams)
        .leftJoin(formTemplates, eq(teams.formTemplateId, formTemplates.id))
        .orderBy(asc(teams.name)),
      db
        .select({
          userId: teamMembers.userId,
          teamId: teamMembers.teamId,
          teamRole: teamMembers.teamRole,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
          userName: users.name,
          username: users.username,
        })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .innerJoin(users, eq(teamMembers.userId, users.id)),
      db
        .select({
          id: calendarBlocks.id,
          title: calendarBlocks.title,
          reason: calendarBlocks.reason,
          startDate: calendarBlocks.startDate,
          endDate: calendarBlocks.endDate,
          scope: calendarBlocks.scope,
          blockType: calendarBlocks.blockType,
          teamId: calendarBlocks.teamId,
          targetUserId: calendarBlocks.targetUserId,
          teamName: teams.name,
          teamCode: teams.code,
          targetUserName: users.name,
          createdAt: calendarBlocks.createdAt,
        })
        .from(calendarBlocks)
        .leftJoin(teams, eq(calendarBlocks.teamId, teams.id))
        .leftJoin(users, eq(calendarBlocks.targetUserId, users.id))
        .orderBy(desc(calendarBlocks.startDate), desc(calendarBlocks.createdAt)),
      db
        .select({
          id: formTemplates.id,
          name: formTemplates.name,
          description: formTemplates.description,
          schema: formTemplates.schema,
        })
        .from(formTemplates)
        .orderBy(desc(formTemplates.updatedAt)),
      getOfficeHeadSettings(),
    ]);

    const blockIds = blockRows.map((b) => b.id);
    const blockUsers =
      blockIds.length > 0
        ? await db
            .select({
              blockId: calendarBlockUsers.blockId,
              userId: users.id,
              name: users.name,
              username: users.username,
            })
            .from(calendarBlockUsers)
            .innerJoin(users, eq(calendarBlockUsers.userId, users.id))
            .where(inArray(calendarBlockUsers.blockId, blockIds))
        : [];

    // Kelompokkan memberships per user & per team
    const membersByUser = new Map<
      string,
      Array<{
        teamId: string;
        teamRole: "LEADER" | "MEMBER";
        teamCode: string;
        teamName: string;
        teamColor: string;
      }>
    >();
    const membersByTeam = new Map<
      string,
      Array<{
        userId: string;
        teamRole: "LEADER" | "MEMBER";
        userName: string;
        username: string;
      }>
    >();

    for (const m of allMemberships) {
      const uArr = membersByUser.get(m.userId) || [];
      uArr.push({
        teamId: m.teamId,
        teamRole: m.teamRole,
        teamCode: m.teamCode,
        teamName: m.teamName,
        teamColor: m.teamColor,
      });
      membersByUser.set(m.userId, uArr);

      const tArr = membersByTeam.get(m.teamId) || [];
      tArr.push({
        userId: m.userId,
        teamRole: m.teamRole,
        userName: m.userName,
        username: m.username,
      });
      membersByTeam.set(m.teamId, tArr);
    }

    const usersByBlock = new Map<
      string,
      Array<{ id: string; name: string; username: string }>
    >();
    for (const bu of blockUsers) {
      const arr = usersByBlock.get(bu.blockId) || [];
      arr.push({ id: bu.userId, name: bu.name, username: bu.username });
      usersByBlock.set(bu.blockId, arr);
    }

    return NextResponse.json({
      users: allUsers.map((u) => ({
        ...u,
        teams: membersByUser.get(u.id) || [],
      })),
      teams: allTeams.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        defaultPerihal: t.defaultPerihal,
        description: t.description,
        color: t.color,
        formType: t.formType,
        formTemplateId: t.formTemplateId,
        formTemplateName: t.formTemplateName,
        formSchema: t.linkedSchema ?? t.legacySchema ?? null,
        isActive: t.isActive,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        members: membersByTeam.get(t.id) || [],
      })),
      blocks: blockRows.map((r) => {
        const targetUsers = usersByBlock.get(r.id) || [];
        if (targetUsers.length === 0 && r.targetUserId && r.targetUserName) {
          targetUsers.push({
            id: r.targetUserId,
            name: r.targetUserName,
            username: "",
          });
        }
        return {
          ...r,
          targetUsers,
        };
      }),
      settings: officeHead,
      templates: allTemplates,
    });
  } catch (err) {
    console.error("Admin bootstrap error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data Panel Admin" },
      { status: 500 }
    );
  }
}
