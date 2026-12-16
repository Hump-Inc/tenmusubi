import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EVENT_PAYMENTS_ENABLED } from "@/lib/constants";
import { loadEventForOrganizer } from "@/lib/eventOrganizerAccess";
import { changeApplicationStatus } from "@/lib/eventApplicationStatus";

const MAX_IDS = 200;

/**
 * POST: 主催者がやり取り中の応募にまとめて結果を出す（出店の決定・見送り）。
 *
 * 大きいイベントは Google フォームで集めて、あとで結果を知らせる形が多い（2026-12-11 MTG）。
 * 一人ずつ開いて押すのは手間なので、選んだ応募に同じ結果と同じひとことを届ける。
 * 中身は1件ずつの操作と同じ（src/lib/eventApplicationStatus.ts）。
 */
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
    // 結果を出すのは主催者本人。運営が代わりに決めることはしない
    if (!result.owner) {
      return NextResponse.json({ error: "この操作は主催者のみ行えます" }, { status: 403 });
    }

    const body = await request.json();
    const next = body.status;
    if (next !== "confirmed" && next !== "rejected") {
      return NextResponse.json({ error: "指定できない状態です" }, { status: 400 });
    }
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.filter((v: unknown): v is string => typeof v === "string").slice(0, MAX_IDS)
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "応募を選んでください" }, { status: 400 });
    }
    if (next === "confirmed" && EVENT_PAYMENTS_ENABLED && body.policyAgreed !== true) {
      return NextResponse.json(
        { error: "キャンセル規定を確認し、同意してください" },
        { status: 400 }
      );
    }

    // ほかの募集の応募が混ざっても触らない
    const applications = await prisma.eventApplication.findMany({
      where: { id: { in: ids }, eventId, status: "open" },
      select: {
        id: true,
        kind: true,
        status: true,
        storeId: true,
        policyVersion: true,
        snapshot: true,
      },
    });

    const event = { title: result.event.title, organizer: { userId: result.event.organizer.userId } };
    let changed = 0;
    let awaitingReply = 0;
    for (const a of applications) {
      // 返事をもらう前のスカウトは、まとめては決定しない。出店内容もキャンセル規定への
      // 同意もまだ無い相手を、一覧から一度に決めてしまわないようにする
      if (next === "confirmed" && a.kind === "scout" && !a.snapshot) {
        awaitingReply += 1;
        continue;
      }
      if (await changeApplicationStatus({ ...a, event }, next, "organizer", body.note)) {
        changed += 1;
      }
    }

    return NextResponse.json({ changed, skipped: ids.length - changed, awaitingReply });
  } catch (error) {
    console.error("Bulk application status error:", error);
    return NextResponse.json({ error: "更新に失敗しました" }, { status: 500 });
  }
}
