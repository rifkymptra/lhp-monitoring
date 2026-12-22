import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/**
 * GET /api/monitoring?teamId=...&month=YYYY-MM&gpsStatus=...
 * - ADMIN / PIMPINAN: dapat memantau semua tim
 * - Ketua Tim (LEADER): hanya dapat memantau tim yang diketuainya saja
 */
export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!currentUser.canMonitor) {
    return NextResponse.json(
      { error: "Akses monitoring khusus Ketua Tim, Pimpinan, dan Admin" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const teamIdFilter = searchParams.get("teamId") || "";
  const monthFilter = searchParams.get("month") || "";
  const gpsFilter = searchParams.get("gpsStatus") || "";

  const isGlobalViewer =
    currentUser.role === "ADMIN" || currentUser.role === "PIMPINAN";

  // Ambil daftar tim yang boleh dipantau user ini
  const visibleTeams = isGlobalViewer
    ? await db.select().from(teams)
    : await db
        .select()
        .from(teams)
        .where(inArray(teams.id, currentUser.ledTeamIds));

  const allowedTeamIds = visibleTeams.map((t) => t.id);
  if (allowedTeamIds.length === 0) {
    return NextResponse.json({
      teams: [],
      items: [],
      summary: { total: 0, verified: 0, mismatch: 0, noGps: 0 },
      mapPins: [],
    });
  }

  const conditions = [];
  if (teamIdFilter && allowedTeamIds.includes(teamIdFilter)) {
    conditions.push(eq(lhps.teamId, teamIdFilter));
  } else {
    conditions.push(inArray(lhps.teamId, allowedTeamIds));
  }

  if (monthFilter && /^\d{4}-\d{2}$/.test(monthFilter)) {
    const [y, m] = monthFilter.split("-").map(Number);
    const firstDay = `${y}-${String(m).padStart(2, "0")}-01`;
    const lastDayNum = new Date(y, m, 0).getDate();
    const lastDay = `${y}-${String(m).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;
    conditions.push(gte(lhps.taskDate, firstDay), lte(lhps.taskDate, lastDay));
  }

  const rows = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      userName: users.name,
      username: users.username,
      teamId: lhps.teamId,
      teamCode: teams.code,
      teamName: teams.name,
      teamColor: teams.color,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      status: lhps.status,
      updatedAt: lhps.updatedAt,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .where(and(...conditions))
    .orderBy(desc(lhps.taskDate), desc(lhps.updatedAt))
    .limit(300);

  const lhpIds = rows.map((r) => r.id);
  const photos =
    lhpIds.length > 0
      ? await db
          .select({
            id: lhpPhotos.id,
            lhpId: lhpPhotos.lhpId,
            imageUrl: lhpPhotos.imageUrl,
            source: lhpPhotos.source,
            gpsStatus: lhpPhotos.gpsStatus,
            latitude: lhpPhotos.latitude,
            longitude: lhpPhotos.longitude,
            accuracyMeters: lhpPhotos.accuracyMeters,
            locationLabel: lhpPhotos.locationLabel,
            capturedAt: lhpPhotos.capturedAt,
            exifDevice: lhpPhotos.exifDevice,
          })
          .from(lhpPhotos)
          .where(inArray(lhpPhotos.lhpId, lhpIds))
      : [];

  const photosByLhp = new Map<string, typeof photos>();
  for (const p of photos) {
    const arr = photosByLhp.get(p.lhpId) || [];
    arr.push(p);
    photosByLhp.set(p.lhpId, arr);
  }

  // Evaluasi status GPS keseluruhan per LHP
  const enriched = rows.map((r) => {
    const lhpPhotoList = photosByLhp.get(r.id) || [];
    let overallGpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS" = "NO_GPS";
    if (lhpPhotoList.some((p) => p.gpsStatus === "VERIFIED")) {
      overallGpsStatus = "VERIFIED";
    } else if (lhpPhotoList.some((p) => p.gpsStatus === "DATE_MISMATCH")) {
      overallGpsStatus = "DATE_MISMATCH";
    }
    return {
      ...r,
      overallGpsStatus,
      photoCount: lhpPhotoList.length,
      photos: lhpPhotoList,
    };
  });

  const summary = {
    total: enriched.length,
    verified: enriched.filter((x) => x.overallGpsStatus === "VERIFIED").length,
    mismatch: enriched.filter((x) => x.overallGpsStatus === "DATE_MISMATCH")
      .length,
    noGps: enriched.filter((x) => x.overallGpsStatus === "NO_GPS").length,
  };

  const filteredItems =
    gpsFilter && ["VERIFIED", "DATE_MISMATCH", "NO_GPS"].includes(gpsFilter)
      ? enriched.filter((x) => x.overallGpsStatus === gpsFilter)
      : enriched;

  const mapPins = filteredItems.flatMap((item) =>
    item.photos
      .filter((p) => p.latitude !== null && p.longitude !== null)
      .map((p) => ({
        photoId: p.id,
        lhpId: item.id,
        userName: item.userName,
        teamCode: item.teamCode,
        teamColor: item.teamColor,
        taskDate: item.taskDate,
        destination: item.destination,
        imageUrl: p.imageUrl,
        source: p.source,
        gpsStatus: p.gpsStatus,
        latitude: p.latitude as number,
        longitude: p.longitude as number,
        accuracyMeters: p.accuracyMeters,
        locationLabel: p.locationLabel,
        capturedAt: p.capturedAt,
        exifDevice: p.exifDevice,
      }))
  );

  return NextResponse.json({
    teams: visibleTeams,
    summary,
    items: filteredItems,
    mapPins,
  });
}
