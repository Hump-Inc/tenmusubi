import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadEventForOrganizer } from "@/lib/eventOrganizerAccess";
import { parseOffsiteVendor } from "@/lib/offsiteVendor";

async function authorize(eventId: string, vendorId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "認証が必要です", status: 401 as const };
  const result = await loadEventForOrganizer(eventId, session.user.id);
  if ("error" in result) return result;
  if (!result.owner) return { error: "この操作は主催者のみ行えます", status: 403 as const };
  const vendor = await prisma.eventOffsiteVendor.findFirst({ where: { id: vendorId, eventId } });
  if (!vendor) return { error: "見つかりません", status: 404 as const };
  return { vendor };
}

// PATCH: 状態・メモなどを更新する
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; vendorId: string }> }
) {
  try {
    const { id, vendorId } = await params;
    const result = await authorize(id, vendorId);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const parsed = parseOffsiteVendor(await request.json(), true);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const vendor = await prisma.eventOffsiteVendor.update({
      where: { id: vendorId },
      data: parsed.data,
    });
    return NextResponse.json({ vendor });
  } catch (error) {
    console.error("Offsite vendor PATCH error:", error);
    return NextResponse.json({ error: "更新に失敗しました" }, { status: 500 });
  }
}

// DELETE: 一覧から消す
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; vendorId: string }> }
) {
  try {
    const { id, vendorId } = await params;
    const result = await authorize(id, vendorId);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    await prisma.eventOffsiteVendor.delete({ where: { id: vendorId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Offsite vendor DELETE error:", error);
    return NextResponse.json({ error: "削除に失敗しました" }, { status: 500 });
  }
}
