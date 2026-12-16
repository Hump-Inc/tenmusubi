import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApplicationForViewer } from "@/lib/eventApplicationAccess";
import { canAnswerSurvey, parseSurvey, surveyClosesAt } from "@/lib/eventSurvey";

async function load(id: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "認証が必要です", status: 401 as const };
  const result = await loadApplicationForViewer(id, session.user.id);
  if (!result.application) return { error: result.error, status: result.status };
  const { application, role } = result;
  const eventDates = await prisma.event.findUnique({
    where: { id: application.event.id },
    select: { endAt: true, status: true, cancelledAt: true },
  });
  if (!eventDates) return { error: "募集が見つかりません", status: 404 as const };
  return { application, role, eventDates };
}

// GET: 開催後アンケートの回答と、いま答えられるか（出店者・主催者）
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await load(id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { application, role, eventDates } = result;
    const response = await prisma.eventSurveyResponse.findUnique({
      where: { applicationId: id },
    });
    return NextResponse.json({
      role,
      application: {
        id: application.id,
        status: application.status,
        store: { id: application.store.id, name: application.store.name },
        event: {
          id: application.event.id,
          title: application.event.title,
          startAt: application.event.startAt,
          endAt: application.event.endAt,
          organizer: { orgName: application.event.organizer.orgName },
        },
      },
      canAnswer: role === "vendor" && canAnswerSurvey(application, eventDates),
      closesAt: surveyClosesAt(eventDates.endAt),
      response,
    });
  } catch (error) {
    console.error("Survey GET error:", error);
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}

// PUT: 回答する（受付期間中は書き直せる。出店者のみ）
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await load(id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { application, role, eventDates } = result;
    if (role !== "vendor") {
      return NextResponse.json({ error: "回答できるのは出店者だけです" }, { status: 403 });
    }
    if (!canAnswerSurvey(application, eventDates)) {
      return NextResponse.json(
        { error: "このアンケートはいま回答できません（出店が決まった募集の開催後、30日間だけ受け付けます）" },
        { status: 400 }
      );
    }

    const parsed = parseSurvey(await request.json());
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const existing = await prisma.eventSurveyResponse.findUnique({
      where: { applicationId: id },
      select: { id: true },
    });
    const response = await prisma.eventSurveyResponse.upsert({
      where: { applicationId: id },
      create: { ...parsed.data, applicationId: id, eventId: application.event.id },
      update: parsed.data,
    });

    // 初回の回答だけ、やり取りに経過を残す（書き直しのたびには残さない）
    if (!existing) {
      await prisma.eventApplicationMessage.create({
        data: { applicationId: id, kind: "system", body: "出店者が開催後アンケートに回答しました" },
      });
    }

    return NextResponse.json({ response }, { status: existing ? 200 : 201 });
  } catch (error) {
    console.error("Survey PUT error:", error);
    return NextResponse.json({ error: "送信に失敗しました" }, { status: 500 });
  }
}
