import { prisma } from "./prisma";
import { createNotification } from "./notifications";
import { formatDateShort } from "./eventFormat";

/**
 * 出店予定のお店（ラインナップ）と、お気に入りに入れている人への出店の知らせ。
 *
 * 来場者の多くは「気になっていたけど行けていなかった店が来るから」来る。地元で
 * ファンのついた店を呼ぶと、その店のお客さんが来てくれる（2026-12-11 MTG）。
 * どの店が出るかを、その店のファンに届けるのが目的。
 *
 * - 載せるのは出店決定の応募のうち、出店者が外していない（lineupHidden=false）もの
 * - 募集が公開中か締切済みで、中止していないときだけ（下書き・中止は出さない）
 * - 店の掲載が非公開（isActive=false）なら出さない
 */

const PUBLIC_EVENT_STATUSES = ["published", "closed"];

/** イベントのページに並べる出店予定のお店 */
export async function getEventLineup(eventId: string) {
  const rows = await prisma.eventApplication.findMany({
    where: {
      eventId,
      status: "confirmed",
      lineupHidden: false,
      store: { isActive: true },
      event: { status: { in: PUBLIC_EVENT_STATUSES }, cancelledAt: null },
    },
    orderBy: { confirmedAt: "asc" },
    select: {
      store: {
        select: {
          id: true,
          name: true,
          category: true,
          area: true,
          images: { where: { isDraft: false }, orderBy: { order: "asc" }, take: 1, select: { url: true } },
        },
      },
    },
  });
  return rows.map((r) => ({
    id: r.store.id,
    name: r.store.name,
    category: r.store.category,
    area: r.store.area,
    image: r.store.images[0]?.url ?? null,
  }));
}

export type LineupStore = Awaited<ReturnType<typeof getEventLineup>>[number];

/** 店のページに出す、これからの出店予定（終わっていないもの） */
export async function getStoreUpcomingEvents(storeId: string, now = new Date(), take = 5) {
  const rows = await prisma.eventApplication.findMany({
    where: {
      storeId,
      status: "confirmed",
      lineupHidden: false,
      store: { isActive: true },
      event: {
        status: { in: PUBLIC_EVENT_STATUSES },
        cancelledAt: null,
        endAt: { gt: now },
      },
    },
    orderBy: { event: { startAt: "asc" } },
    take,
    select: {
      event: {
        select: { id: true, title: true, startAt: true, endAt: true, venueName: true, area: true },
      },
    },
  });
  return rows.map((r) => r.event);
}

/**
 * 出店が決まった店を、お気に入りに入れている人に知らせる。1つの応募につき1回だけ。
 * 終わったイベント・載せないことにした応募・非公開の店・公開していない募集には送らない。
 * 店の持ち主と主催者本人には送らない。
 */
export async function notifyStoreFans(applicationId: string, now = new Date()) {
  const app = await prisma.eventApplication.findUnique({
    where: { id: applicationId },
    select: {
      status: true,
      lineupHidden: true,
      fansNotifiedAt: true,
      store: { select: { id: true, name: true, ownerId: true, isActive: true } },
      event: {
        select: {
          id: true,
          title: true,
          startAt: true,
          endAt: true,
          venueName: true,
          area: true,
          status: true,
          cancelledAt: true,
          organizer: { select: { userId: true } },
        },
      },
    },
  });
  if (!app) return 0;
  const { event, store } = app;
  if (
    app.status !== "confirmed" ||
    app.lineupHidden ||
    app.fansNotifiedAt ||
    !store.isActive ||
    !PUBLIC_EVENT_STATUSES.includes(event.status) ||
    event.cancelledAt ||
    event.endAt <= now
  ) {
    return 0;
  }

  // 同時に呼ばれても二重に送らないよう、印を先に付けられたときだけ送る
  const marked = await prisma.eventApplication.updateMany({
    where: { id: applicationId, fansNotifiedAt: null },
    data: { fansNotifiedAt: now },
  });
  if (marked.count === 0) return 0;

  const fans = await prisma.storeFavorite.findMany({
    where: {
      storeId: store.id,
      userId: {
        notIn: [store.ownerId, event.organizer.userId].filter((v): v is string => !!v),
      },
    },
    select: { userId: true },
  });

  const when = formatDateShort(event.startAt);
  for (const fan of fans) {
    await createNotification({
      userId: fan.userId,
      // お気に入りにした結果として届くもの。フォロー中の主催者の新着と同じ扱いにする
      type: "event",
      title: `${store.name}が${when}に出店します`,
      body: `お気に入りの${store.name}が「${event.title}」（${event.area}・${event.venueName}）に出店します。`,
      link: `/events/${event.id}`,
    }).catch((e) => console.error("Store fan notification error:", e));
  }
  return fans.length;
}
