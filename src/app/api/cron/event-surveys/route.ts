import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendSurveyRequests } from "@/lib/eventSurvey";

/**
 * 開催が終わった募集の出店者へ、開催後アンケートの依頼を送る。1日1回（9時）、Vercel Cron から叩かれる。
 *
 * 夜まで続くイベントもあるので、終了から6時間以上たったものだけ送る（夕方に終われば翌朝届く）。
 * 公開から時間のたった募集にまとめて届かないよう、終了から3日を過ぎたものは対象にしない。
 * 主催者が画面から先に送っていれば Event.surveyRequestedAt が入っているので送らない。
 */
const MIN_HOURS_AFTER_END = 6;
// 受付は終了から7日（SURVEY_OPEN_DAYS）。遅れて送っても答える日数が残るよう、送るのは3日目まで
const MAX_DAYS_AFTER_END = 3;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const header = request.headers.get("authorization");
    if (header !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "権限がありません" }, { status: 401 });
    }
  }

  try {
    const now = new Date();
    const events = await prisma.event.findMany({
      where: {
        surveyRequestedAt: null,
        status: { not: "cancelled" },
        cancelledAt: null,
        endAt: {
          lte: new Date(now.getTime() - MIN_HOURS_AFTER_END * 60 * 60 * 1000),
          gte: new Date(now.getTime() - MAX_DAYS_AFTER_END * 24 * 60 * 60 * 1000),
        },
        applications: { some: { status: "confirmed" } },
      },
      select: { id: true },
    });

    let requested = 0;
    for (const event of events) {
      const sent = await sendSurveyRequests(event.id, now);
      if (sent !== null) requested += sent;
    }

    return NextResponse.json({ events: events.length, requested });
  } catch (error) {
    console.error("Event survey cron error:", error);
    return NextResponse.json({ error: "処理に失敗しました" }, { status: 500 });
  }
}
