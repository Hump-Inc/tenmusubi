import Link from "next/link";
import Image from "next/image";
import { Store as StoreIcon, Sparkles, ImageDown } from "lucide-react";
import type { LineupStore } from "@/lib/eventLineup";

/**
 * 出店予定のお店。来場者が「気になっていた店が来る」と知るためのもの（2026-12-11 MTG）。
 * 店のページへリンクし、そこからお気に入りに入れられるようにする。
 */
export function EventLineup({
  stores,
  imageHref,
}: {
  stores: LineupStore[];
  // 告知用の画像（主催者と出店が決まった出店者にだけ渡す）
  imageHref?: string;
}) {
  if (stores.length === 0) return null;
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6 mb-4">
      <h2 className="mb-1 flex items-center gap-2 font-bold text-gray-900">
        <Sparkles className="h-5 w-5 text-orange-500" />
        出店予定のお店（{stores.length}店）
      </h2>
      <p className="mb-4 text-xs text-gray-500">出店が決まったお店です。当日の都合で変わることがあります。</p>
      {imageHref && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-orange-50 px-4 py-3">
          <a
            href={imageHref}
            target="_blank"
            rel="noopener"
            download="lineup.png"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-orange-700 hover:underline"
          >
            <ImageDown className="h-4 w-4" />
            告知用の画像を開く
          </a>
          <span className="text-xs text-gray-600">
            出店者ラインナップを1枚にまとめた画像です。Instagram などでの告知にお使いください。
          </span>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stores.map((s) => (
          <li key={s.id}>
            <Link
              href={`/store/${s.id}`}
              className="group block overflow-hidden rounded-xl border border-gray-100 hover:border-orange-200"
            >
              <div className="relative aspect-[4/3] bg-gray-100">
                {s.image ? (
                  <Image
                    src={s.image}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="(min-width: 640px) 200px, 45vw"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <StoreIcon className="h-6 w-6 text-gray-300" />
                  </div>
                )}
              </div>
              <div className="p-2.5">
                <p className="truncate text-sm font-medium text-gray-900 group-hover:text-orange-600">
                  {s.name}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {[s.category, s.area].filter(Boolean).join(" ・ ") || "　"}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
