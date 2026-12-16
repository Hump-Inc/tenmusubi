import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadEventForOrganizer } from "@/lib/eventOrganizerAccess";
import { sendSurveyRequests, summarizeSurvey, surveyClosesAt } from "@/lib/eventSurvey";

// GET: 開催後アンケートの集計と回答の一覧（主催者・運営）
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
    const { event, owner } = result;

    const [confirmed, responses] = await Promise.all([
      prisma.eventApplication.findMany({
        where: { eventId, status: "confirmed" },
        select: { id: true, store: { select: { id: true, name: true, category: true } } },
      }),
      prisma.eventSurveyResponse.findMany({
        where: { eventId },
        orderBy: { createdAt: "asc" },
        include: {
          application: { select: { store: { select: { id: true, name: true, category: true } } } },
        },
      }),
    ]);

    // 業種ごとの集計。キッチンカーと物販で出店料を分ける判断に使う（2026-12-11 MTG）
    const groups = new Map<string, typeof responses>();
    for (const r of responses) {
      const key = r.application.store.category || "業種未設定";
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }

    const answered = new Set(responses.map((r) => r.applicationId));
    const now = new Date();
    const ended = event.endAt <= now;

    return NextResponse.json({
      isOwner: owner,
      event: {
        id: event.id,
        title: event.title,
        startAt: event.startAt,
        endAt: event.endAt,
        status: event.status,
        exhibitFee: event.exhibitFee,
        surveyRequestedAt: event.surveyRequestedAt,
      },
      closesAt: surveyClosesAt(event.endAt),
      canRequest:
        owner &&
        ended &&
        !event.surveyRequestedAt &&
        event.status !== "cancelled" &&
        !event.cancelledAt &&
        confirmed.length > 0,
      confirmedCount: confirmed.length,
      summary: summarizeSurvey(responses),
      byCategory: [...groups.entries()].map(([category, rows]) => ({
        category,
        summary: summarizeSurvey(rows),
      })),
      responses: responses.map((r) => ({
        id: r.id,
        applicationId: r.applicationId,
        store: r.application.store,
        customerCount: r.customerCount,
        salesBand: r.salesBand,
        turnout: r.turnout,
        feeFeeling: r.feeFeeling,
        wantAgain: r.wantAgain,
        comment: r.comment,
        updatedAt: r.updatedAt,
      })),
      unanswered: confirmed
        .filter((a) => !answered.has(a.id))
        .map((a) => ({ applicationId: a.id, store: a.store })),
    });
  } catch (error) {
    console.error("Event survey GET error:", error);
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}

// POST: アンケートの依頼を今すぐ送る（開催後、まだ送っていないときだけ。主催者のみ）
export async function POST(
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
    if (!result.owner) {
      return NextResponse.json({ error: "この操作は主催者のみ行えます" }, { status: 403 });
    }
    const { event } = result;
    if (event.status === "cancelled" || event.cancelledAt) {
      return NextResponse.json({ error: "中止した募集には送れません" }, { status: 400 });
    }
    if (event.endAt > new Date()) {
      return NextResponse.json({ error: "開催が終わってから送れます" }, { status: 400 });
    }

    const sent = await sendSurveyRequests(eventId);
    if (sent === null) {
      return NextResponse.json({ error: "すでに送っています" }, { status: 400 });
    }
    return NextResponse.json({ sent }, { status: 201 });
  } catch (error) {
    console.error("Event survey POST error:", error);
    return NextResponse.json({ error: "送信に失敗しました" }, { status: 500 });
  }
}
