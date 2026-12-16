import { prisma } from "./prisma";
import { createNotification } from "./notifications";
import { EVENT_PAYMENTS_ENABLED } from "./constants";
import { CANCELLATION_POLICY_VERSION } from "./cancellationPolicy";
import { notifyStoreFans } from "./eventLineup";

/**
 * 応募の成立・見送り・取り下げ。
 *
 * 1件ずつの操作（/api/applications/[id]/status）と、主催者がまとめて結果を出す操作
 * （/api/events/[id]/applications/bulk-status。2026-12-11 MTG）の両方がここを通る。
 * 見送りと取り下げでは開示中の書類をすべて失効させる。話が流れた相手に
 * 営業許可証が見え続けることがあってはならない。
 */
export type ApplicationNextStatus = "confirmed" | "rejected" | "withdrawn";

export const STATUS_RULES: Record<
  ApplicationNextStatus,
  { role: "vendor" | "organizer"; label: string }
> = {
  confirmed: { role: "organizer", label: "出店が決定しました" },
  rejected: { role: "organizer", label: "主催者が見送りとしました" },
  withdrawn: { role: "vendor", label: "出店者が応募を取り下げました" },
};

export function isNextStatus(value: unknown): value is ApplicationNextStatus {
  return typeof value === "string" && value in STATUS_RULES;
}

export const STATUS_NOTE_MAX = 500;

type ApplicationForChange = {
  id: string;
  kind: string;
  status: string;
  storeId: string;
  policyVersion: string | null;
  event: { title: string; organizer: { userId: string } };
};

/**
 * 状態を変え、経過記録を残し、相手に知らせる。
 * 呼ぶ側で役割（主催者か出店者か）と、いま "open" であることを確かめておくこと。
 * 出店の決定では、呼ぶ側でキャンセル規定への同意を確かめておくこと。
 */
export async function changeApplicationStatus(
  application: ApplicationForChange,
  next: ApplicationNextStatus,
  actorRole: "vendor" | "organizer",
  rawNote?: unknown
) {
  const rule = STATUS_RULES[next];
  const now = new Date();
  const closing = next === "rejected" || next === "withdrawn";
  // 主催者から声をかけたスカウトを断るのは「取り下げ」ではなく「辞退」
  const label =
    next === "withdrawn" && application.kind === "scout"
      ? "出店者がスカウトを辞退しました"
      : rule.label;

  // 一括の操作と1件の操作が重なっても二重に知らせないよう、open のときだけ更新する
  const updated = await prisma.eventApplication.updateMany({
    where: { id: application.id, status: "open" },
    data: {
      status: next,
      confirmedAt: next === "confirmed" ? now : null,
      ...(next === "confirmed" && EVENT_PAYMENTS_ENABLED
        ? {
            organizerPolicyAgreedAt: now,
            policyVersion: application.policyVersion ?? CANCELLATION_POLICY_VERSION,
          }
        : {}),
      closedAt: closing ? now : null,
      lastMessageAt: now,
    },
  });
  if (updated.count === 0) return false;

  // 話が流れたら開示は残さない
  if (closing) {
    await prisma.eventApplicationDocument.updateMany({
      where: { applicationId: application.id, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, STATUS_NOTE_MAX) : "";
  await prisma.eventApplicationMessage.create({
    data: {
      applicationId: application.id,
      kind: "system",
      body: closing
        ? `${label}${note ? `（${note}）` : ""}。開示されていた書類は表示されなくなりました。`
        : label,
    },
  });

  // 相手に必ず知らせる。結果を待っている側が放置されないようにする。
  const store = await prisma.store.findUnique({
    where: { id: application.storeId },
    select: { ownerId: true, name: true },
  });
  const targetUserId =
    actorRole === "organizer" ? store?.ownerId : application.event.organizer.userId;

  if (targetUserId) {
    await createNotification({
      userId: targetUserId,
      type: "booking",
      title:
        next === "confirmed"
          ? `出店が決定しました: ${application.event.title}`
          : next === "rejected"
            ? `見送りとなりました: ${application.event.title}`
            : application.kind === "scout"
              ? `スカウトが辞退されました: ${store?.name ?? ""}`
              : `応募が取り下げられました: ${store?.name ?? ""}`,
      body: note || label,
      link: `/events/applications/${application.id}`,
    }).catch((e) => console.error("Application status notification error:", e));
  }

  // 出店が決まったら、その店をお気に入りに入れている人へ知らせる（src/lib/eventLineup.ts）
  if (next === "confirmed") {
    await notifyStoreFans(application.id).catch((e) =>
      console.error("Store fan notification error:", e)
    );
  }

  return true;
}
