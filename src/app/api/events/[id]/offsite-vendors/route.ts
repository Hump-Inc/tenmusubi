import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadEventForOrganizer } from "@/lib/eventOrganizerAccess";
import { parseOffsiteVendor } from "@/lib/offsiteVendor";

const MAX_PER_EVENT = 300;

// GET: てんむすび外の出店者の一覧（主催者・運営のみ）
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
    }
    const { id: eventId } = await params;
    const result = await loadEventForOrganizer(eventId, session.user.id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const vendors = await prisma.eventOffsiteVendor.findMany({
      where: { eventId },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ vendors });
  } catch (error) {
    console.error("Offsite vendors GET error:", error);
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}

// POST: てんむすび外の出店者を追加する（主催者のみ）
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
    }
    const { id: eventId } = await params;
    const result = await loadEventForOrganizer(eventId, session.user.id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    if (!result.owner) {
      return NextResponse.json({ error: "この操作は主催者のみ行えます" }, { status: 403 });
    }

    const parsed = parseOffsiteVendor(await request.json(), false);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const count = await prisma.eventOffsiteVendor.count({ where: { eventId } });
    if (count >= MAX_PER_EVENT) {
      return NextResponse.json({ error: "これ以上追加できません" }, { status: 400 });
    }

    const vendor = await prisma.eventOffsiteVendor.create({
      data: { ...parsed.data, name: parsed.data.name!, eventId },
    });
    return NextResponse.json({ vendor }, { status: 201 });
  } catch (error) {
    console.error("Offsite vendors POST error:", error);
    return NextResponse.json({ error: "追加に失敗しました" }, { status: 500 });
  }
}
