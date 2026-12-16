import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadApplicationForViewer } from "@/lib/eventApplicationAccess";
import { EVENT_PAYMENTS_ENABLED } from "@/lib/constants";
import {
  STATUS_RULES,
  changeApplicationStatus,
  isNextStatus,
} from "@/lib/eventApplicationStatus";

/**
 * PATCH: 成立・見送り・取り下げ。
 *
 * 成立と見送りは主催者、取り下げは出店者。処理の中身は src/lib/eventApplicationStatus.ts。
 */
export async function PATCH(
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

    const body = await request.json();
    const next = body.status;

    if (!isNextStatus(next)) {
      return NextResponse.json({ error: "指定できない状態です" }, { status: 400 });
    }
    const rule = STATUS_RULES[next];
    if (role !== rule.role) {
      return NextResponse.json(
        {
          error:
            rule.role === "organizer"
              ? "この操作は主催者のみ行えます"
              : "この操作は出店者のみ行えます",
        },
        { status: 403 }
      );
    }
    if (application.status !== "open") {
      return NextResponse.json(
        { error: "このやり取りはすでに終了しています" },
        { status: 400 }
      );
    }

    // 出店の決定で出店料が確定する。主催者にもキャンセル規定へ同意してもらう。
    if (next === "confirmed" && EVENT_PAYMENTS_ENABLED && body.policyAgreed !== true) {
      return NextResponse.json(
        { error: "キャンセル規定を確認し、同意してください" },
        { status: 400 }
      );
    }

    const changed = await changeApplicationStatus(application, next, rule.role, body.note);
    if (!changed) {
      return NextResponse.json(
        { error: "このやり取りはすでに終了しています" },
        { status: 400 }
      );
    }

    return NextResponse.json({ status: next });
  } catch (error) {
    console.error("Application status PATCH error:", error);
    return NextResponse.json({ error: "更新に失敗しました" }, { status: 500 });
  }
}
