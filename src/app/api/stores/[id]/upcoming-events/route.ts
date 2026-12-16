import { NextResponse } from "next/server";
import { getStoreUpcomingEvents } from "@/lib/eventLineup";

// GET: 店のこれからの出店予定（公開。店のページの「出店予定」に使う）
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const events = await getStoreUpcomingEvents(id);
    return NextResponse.json({ events });
  } catch (error) {
    console.error("Store upcoming events GET error:", error);
    return NextResponse.json({ error: "取得に失敗しました" }, { status: 500 });
  }
}
