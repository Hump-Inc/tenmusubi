import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { jst } from "@/lib/eventFormat";
import { getEventLineup } from "@/lib/eventLineup";
import { loadZenMaruGothic } from "@/lib/ogFont";

/**
 * 出店者ラインナップの告知画像（1080×1350、Instagram の縦長投稿の大きさ）。
 *
 * 来場者は「気になっていた店が来る」から来る（2026-12-11 MTG）。主催者と出店者が
 * それぞれのアカウントで「この店が出ます」を告知できるように、出店予定のお店を1枚にまとめる。
 * 載せるのはイベントのページの「出店予定のお店」と同じ店（src/lib/eventLineup.ts）。
 * 店の写真は使わない（取り寄せが遅く、画像の権利も店ごとに違うため）。
 */

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const MAX_NAMES = 18;

function dateLabel(start: Date, end: Date) {
  const s = jst(start);
  const e = jst(end);
  const day = (j: ReturnType<typeof jst>) => `${j.month}/${j.day}(${WEEK[j.weekday]})`;
  const time = (j: ReturnType<typeof jst>) => `${j.hour}:${String(j.minute).padStart(2, "0")}`;
  return day(s) === day(e)
    ? `${day(s)} ${time(s)}〜${time(e)}`
    : `${day(s)}〜${day(e)}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    select: {
      title: true,
      startAt: true,
      endAt: true,
      venueName: true,
      area: true,
      status: true,
      cancelledAt: true,
    },
  });
  if (!event || !["published", "closed"].includes(event.status) || event.cancelledAt) {
    return new Response("Not found", { status: 404 });
  }
  const lineup = await getEventLineup(id);
  if (lineup.length === 0) {
    return new Response("Not found", { status: 404 });
  }

  const shown = lineup.slice(0, MAX_NAMES);
  const rest = lineup.length - shown.length;
  const date = dateLabel(event.startAt, event.endAt);
  const place = `${event.area}・${event.venueName}`;
  const heading = `出店者ラインナップ（${lineup.length}店）`;
  const more = rest > 0 ? `ほか${rest}店` : "";
  const brand = "てんむすび";
  const titleSize = event.title.length > 18 ? 56 : 68;
  // 店が多いときは字を小さくし、2列にする
  const twoColumns = shown.length > 6;
  const nameSize = shown.length > 12 ? 30 : shown.length > 6 ? 34 : 44;

  const font = await loadZenMaruGothic(
    `${event.title}${date}${place}${heading}${more}${brand}${shown.map((s) => s.name).join("")}・`
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: "72px 72px 64px",
          background: "#fdf6ee",
          borderTop: "28px solid #d35f2d",
          fontFamily: font ? "Zen Maru Gothic" : undefined,
          color: "#2b2118",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 44, color: "#d35f2d" }}>{date}</div>
          <div style={{ display: "block", fontSize: titleSize, lineHeight: 1.3, lineClamp: 2 }}>
            {event.title}
          </div>
          <div style={{ display: "block", fontSize: 34, color: "#5c4a3d", lineClamp: 1 }}>{place}</div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            marginTop: 48,
            padding: "40px 44px",
            borderRadius: 32,
            background: "#ffffff",
          }}
        >
          <div style={{ fontSize: 36, color: "#d35f2d", marginBottom: 28 }}>{heading}</div>
          <div style={{ display: "flex", flexWrap: "wrap", rowGap: 18 }}>
            {shown.map((s) => (
              <div
                key={s.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  width: twoColumns ? "50%" : "100%",
                  paddingRight: 20,
                  fontSize: nameSize,
                }}
              >
                <div
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    background: "#e8a86b",
                    marginRight: 16,
                    flexShrink: 0,
                  }}
                />
                <div style={{ display: "block", lineClamp: 1 }}>{s.name}</div>
              </div>
            ))}
          </div>
          {more && <div style={{ fontSize: 32, color: "#8a6a52", marginTop: 24 }}>{more}</div>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 40 }}>
          <div style={{ width: 22, height: 22, borderRadius: 11, background: "#d35f2d" }} />
          <div style={{ width: 22, height: 22, borderRadius: 11, background: "#e8a86b" }} />
          <div style={{ fontSize: 32, color: "#8a6a52" }}>{brand}</div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts: font ? [{ name: "Zen Maru Gothic", data: font, weight: 700, style: "normal" }] : undefined,
      headers: {
        // 出店者が載せる・外すで中身が変わるので、短めに持たせる
        "Cache-Control": "public, max-age=300, s-maxage=600",
      },
    }
  );
}
