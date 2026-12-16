import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApplicationForViewer } from "@/lib/eventApplicationAccess";

const ORGANIZER_NOTE_MAX = 2000;

/**
 * PUT: 主催者だけが見るメモを書く。出店者には見せないので、出店者は書けず読めもしない。
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
    }
    const { id } = await params;
    const result = await loadApplicationForViewer(id, session.user.id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    if (result.role !== "organizer") {
      return NextResponse.json({ error: "この操作は主催者のみ行えます" }, { status: 403 });
    }

    const body = await request.json();
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > ORGANIZER_NOTE_MAX) {
      return NextResponse.json(
        { error: `メモは${ORGANIZER_NOTE_MAX}文字以内にしてください` },
        { status: 400 }
      );
    }

    await prisma.eventApplication.update({
      where: { id },
      data: { organizerNote: note || null },
    });
    return NextResponse.json({ note: note || null });
  } catch (error) {
    console.error("Organizer note PUT error:", error);
    return NextResponse.json({ error: "保存に失敗しました" }, { status: 500 });
  }
}
