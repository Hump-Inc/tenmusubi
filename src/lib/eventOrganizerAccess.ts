import { prisma } from "./prisma";
import { isAdmin } from "./auth";

/**
 * 募集の持ち主（主催者）か運営かを確かめて、募集を返す。
 * 主催者向けの管理の操作（一斉連絡・まとめての結果・てんむすび外の出店者）で使う。
 */
export async function loadEventForOrganizer(eventId: string, userId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { organizer: { select: { id: true, userId: true, orgName: true } } },
  });
  if (!event) return { error: "募集が見つかりません", status: 404 as const };
  const owner = event.organizer.userId === userId;
  if (!owner && !(await isAdmin(userId))) {
    return { error: "権限がありません", status: 403 as const };
  }
  return { event, owner };
}
