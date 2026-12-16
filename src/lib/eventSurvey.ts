import { prisma } from "./prisma";
import { createNotification } from "./notifications";
import { surveyClosesAt } from "./eventSurveyOptions";

/**
 * 開催後アンケート（2026-12-11 MTG）。
 *
 * 主催者は開催後に出店者へ客数・売上の感触を聞き、次回の出店料（キッチンカーと物販で
 * 分けるなど）や呼ぶ店の組み合わせを決めている。これまでは LINE や Google フォームで
 * 聞いていたので、出店が決まった応募に紐づけて、てんむすびの中で聞けるようにする。
 *
 * - 依頼は開催が終わった翌朝の cron（/api/cron/event-surveys）か、主催者の操作で送る
 * - 答えられるのは出店が決まった出店者だけ。回答は店名つきで主催者に見える
 * - 売上は金額そのものではなく幅で聞き、答えないこともできる
 */

export * from "./eventSurveyOptions";

/**
 * 募集に出店が決まった店へアンケートの依頼を送る。送った印は Event.surveyRequestedAt。
 * 同時に呼ばれても二重に送らないよう、印を先に付けられたときだけ送る。
 * 戻り値は依頼を送った応募の数（すでに送り済みなら null）。
 */
export async function sendSurveyRequests(eventId: string, now = new Date()) {
  const marked = await prisma.event.updateMany({
    where: { id: eventId, surveyRequestedAt: null },
    data: { surveyRequestedAt: now },
  });
  if (marked.count === 0) return null;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      title: true,
      endAt: true,
      organizer: { select: { orgName: true } },
      applications: {
        where: { status: "confirmed", surveyResponse: null },
        select: { id: true, store: { select: { ownerId: true } } },
      },
    },
  });
  if (!event) return 0;

  const closes = surveyClosesAt(event.endAt);
  const closesLabel = `${closes.getMonth() + 1}/${closes.getDate()}`;
  const body =
    `${event.organizer.orgName}から開催後アンケートのお願いです。` +
    `客数や売上の感触、出店料について教えてください（1分ほど・${closesLabel}まで）。` +
    `回答は店名つきで主催者に届き、次回の開催の参考になります。`;

  for (const app of event.applications) {
    await prisma.eventApplicationMessage.create({
      data: { applicationId: app.id, kind: "system", body: "主催者から開催後アンケートのお願いが届きました" },
    });
    await prisma.eventApplication.update({
      where: { id: app.id },
      data: { lastMessageAt: now },
    });
    if (!app.store.ownerId) continue;
    await createNotification({
      userId: app.store.ownerId,
      type: "booking",
      title: `開催後アンケートのお願い: ${event.title}`,
      body,
      link: `/events/applications/${app.id}/survey`,
    }).catch((e) => console.error("Survey request notification error:", e));
  }
  return event.applications.length;
}

