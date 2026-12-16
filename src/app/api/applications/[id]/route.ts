import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApplicationForViewer, readFieldFor } from "@/lib/eventApplicationAccess";
import { parseSnapshot, checkFit } from "@/lib/eventApplicationSnapshot";
import { paymentView, platformFeePercent, payoutDueAt } from "@/lib/eventPayments";
import { EVENT_PAYMENTS_ENABLED } from "@/lib/constants";
import { cancellationPreview, cancellationView } from "@/lib/eventCancellation";

// GET: 応募1件とやり取りの内容
export async function GET(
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
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { application, role } = result;

    const messages = await prisma.eventApplicationMessage.findMany({
      where: { applicationId: id },
      orderBy: { createdAt: "asc" },
      include: { sender: { select: { id: true, name: true, image: true } } },
    });

    // 開示中の書類。ファイルへの経路は返さず、配信は専用APIを通す。
    const disclosures = await prisma.eventApplicationDocument.findMany({
      where: { applicationId: id, revokedAt: null },
      include: {
        document: { select: { id: true, type: true, label: true, expiresOn: true, mimeType: true } },
      },
      orderBy: { disclosedAt: "asc" },
    });

    const snapshot = parseSnapshot(application.snapshot);
    const fit = snapshot ? checkFit(snapshot, application.event) : [];

    // 出店者には、開示先を選ぶための自分の書類一覧を返す。
    // 共有ページ用の visibility はここでは効かせない。この主催者に見せるかは
    // 出店者がこの場で個別に決めることなので。
    const myDocuments =
      role === "vendor"
        ? await prisma.applicationDocument.findMany({
            where: { storeId: application.storeId },
            orderBy: { order: "asc" },
            select: { id: true, type: true, label: true, expiresOn: true, mimeType: true },
          })
        : [];

    // 決済を切っている間は、過去の請求も含めて出さない（入口を出さないのと揃える）
    const payments = !EVENT_PAYMENTS_ENABLED ? [] : await prisma.eventPayment.findMany({
      where: { applicationId: id },
      orderBy: { createdAt: "asc" },
    });

    // 出店料を払ったあとのキャンセル。手続きがあればその内容、無ければ「今申し出たら
    // いくらか」（申し出られない応募では null）
    const cancellationRow = !EVENT_PAYMENTS_ENABLED
      ? null
      : await prisma.eventCancellation.findUnique({ where: { applicationId: id } });
    const cancellation = cancellationRow ? cancellationView(cancellationRow) : null;
    const cancelPreview =
      EVENT_PAYMENTS_ENABLED && !cancellationRow && role !== "admin"
        ? await cancellationPreview(id)
        : null;

    // 主催者には、請求できる状態か（受け取り口座の設定が済んでいるか）を返す
    const payouts =
      EVENT_PAYMENTS_ENABLED && role === "organizer"
        ? await prisma.organizerProfile
            .findUnique({
              where: { id: application.event.organizer.id },
              select: { stripeChargesEnabled: true },
            })
            .then((o) => ({
              ready: o?.stripeChargesEnabled === true,
              feePercent: platformFeePercent(),
              payoutDueAt: payoutDueAt(new Date(application.event.endAt)),
            }))
        : null;

    // 開催後アンケートに答え済みか（入口の文言を変えるだけなので有無だけ返す）
    const surveyAnswered =
      application.status === "confirmed"
        ? (await prisma.eventSurveyResponse.count({ where: { applicationId: id } })) > 0
        : false;

    // 開いた時点で既読にする
    const field = readFieldFor(role);
    if (field) {
      await prisma.eventApplication
        .update({ where: { id }, data: { [field]: new Date() } })
        .catch(() => {});
    }

    return NextResponse.json({
      role,
      application: {
        id: application.id,
        kind: application.kind,
        status: application.status,
        message: application.message,
        documentRequestedAt: application.documentRequestedAt,
        confirmedAt: application.confirmedAt,
        closedAt: application.closedAt,
        createdAt: application.createdAt,
        // 主催者だけのメモ。出店者には返さない
        organizerNote: role === "vendor" ? null : application.organizerNote,
        lineupHidden: application.lineupHidden,
        store: {
          id: application.store.id,
          name: application.store.name,
          category: application.store.category,
        },
        event: application.event,
      },
      snapshot,
      fit,
      messages: messages.map((m) => ({
        id: m.id,
        kind: m.kind,
        body: m.body,
        createdAt: m.createdAt,
        sender: m.sender,
        // 自分の投稿かどうかは senderId で判断する
        isMine: !!m.senderId && m.senderId === session.user!.id,
      })),
      disclosures: disclosures.map((d) => ({
        id: d.id,
        disclosedAt: d.disclosedAt,
        document: d.document,
      })),
      myDocuments,
      payments: payments.map((p) => paymentView(p, role)),
      payouts,
      cancellation,
      cancelPreview,
      paymentsEnabled: EVENT_PAYMENTS_ENABLED,
      surveyAnswered,
    });
  } catch (error) {
    console.error("Application GET error:", error);
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}
