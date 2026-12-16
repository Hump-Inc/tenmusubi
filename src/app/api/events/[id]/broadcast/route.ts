import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadEventForOrganizer } from "@/lib/eventOrganizerAccess";
import { createNotification } from "@/lib/notifications";

const BROADCAST_MAX = 2000;

/**
 * POST: 主催者から出店者へ同じ文をまとめて送る（搬入時間・配置・持ち物など）。
 *
 * これまでは LINE グループや個別の DM で伝えていて、「誰にどこまで話したか」が
 * 分からなくなっていた（2026-12-11 MTG）。応募ごとのやり取りに主催者の投稿として
 * 載せるので、あとから一人ずつのやり取りを開いても経緯が追える。
 *
 * target: "confirmed"（出店決定のみ。既定） | "active"（やり取り中も含む）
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
    if (!result.owner) {
      return NextResponse.json({ error: "この操作は主催者のみ行えます" }, { status: 403 });
    }
    const { event } = result;

    const body = await request.json();
    const text = typeof body.body === "string" ? body.body.trim() : "";
    if (!text) {
      return NextResponse.json({ error: "本文を入力してください" }, { status: 400 });
    }
    if (text.length > BROADCAST_MAX) {
      return NextResponse.json(
        { error: `本文は${BROADCAST_MAX}文字以内にしてください` },
        { status: 400 }
      );
    }
    const statuses = body.target === "active" ? ["open", "confirmed"] : ["confirmed"];

    const applications = await prisma.eventApplication.findMany({
      where: { eventId, status: { in: statuses } },
      select: { id: true, store: { select: { ownerId: true } } },
    });
    if (applications.length === 0) {
      return NextResponse.json({ error: "送る相手がいません" }, { status: 400 });
    }

    const now = new Date();
    for (const app of applications) {
      await prisma.eventApplicationMessage.create({
        data: { applicationId: app.id, senderId: session.user.id, body: text },
      });
      await prisma.eventApplication.update({
        where: { id: app.id },
        // 送った主催者は既読のまま
        data: { lastMessageAt: now, organizerLastReadAt: now },
      });
      if (!app.store.ownerId) continue;
      await createNotification({
        userId: app.store.ownerId,
        type: "message",
        title: `${event.organizer.orgName}からのお知らせ: ${event.title}`,
        body: text,
        link: `/events/applications/${app.id}`,
      }).catch((e) => console.error("Broadcast notification error:", e));
    }

    return NextResponse.json({ sent: applications.length }, { status: 201 });
  } catch (error) {
    console.error("Event broadcast error:", error);
    return NextResponse.json({ error: "送信に失敗しました" }, { status: 500 });
  }
}
