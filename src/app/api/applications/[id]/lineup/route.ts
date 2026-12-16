import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApplicationForViewer } from "@/lib/eventApplicationAccess";
import { notifyStoreFans } from "@/lib/eventLineup";

/**
 * PUT: 出店予定のお店としてイベントのページ・店のページに載せるかを出店者が決める。
 * 既定は載せる。載せることにしたとき、まだ知らせていなければお気に入りの人へ知らせる。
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
    if (!result.application) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    if (result.role !== "vendor") {
      return NextResponse.json({ error: "この操作は出店者のみ行えます" }, { status: 403 });
    }

    const body = await request.json();
    if (typeof body.hidden !== "boolean") {
      return NextResponse.json({ error: "入力が正しくありません" }, { status: 400 });
    }

    await prisma.eventApplication.update({
      where: { id },
      data: { lineupHidden: body.hidden },
    });
    if (!body.hidden) {
      await notifyStoreFans(id).catch((e) => console.error("Store fan notification error:", e));
    }
    return NextResponse.json({ hidden: body.hidden });
  } catch (error) {
    console.error("Lineup PUT error:", error);
    return NextResponse.json({ error: "更新に失敗しました" }, { status: 500 });
  }
}
