/**
 * スカウトの候補の並べ方（2026-12-11 MTG）。
 *
 * 集客がうまくいった主催者は、まず地元で活躍している店を呼んでいた。店ごとにファンが
 * ついていて、そのお客さんが来てくれるため（遠くの店を呼ぶと、そのファンは来にくい）。
 * 声をかける相手を選ぶときに、地元の店・てんむすびで人気や実績のある店が先に見えるようにする。
 *
 * 並び順: 主催者をフォローしている → 地元の度合い → 人気・実績の点数
 */

export type LocalLevel = "city" | "prefecture" | "available" | null;

export const LOCAL_LABEL: Record<Exclude<LocalLevel, null>, string> = {
  city: "同じ市町村",
  prefecture: "同じ県",
  available: "出店エリア内",
};

const LOCAL_RANK: Record<Exclude<LocalLevel, null>, number> = {
  city: 3,
  prefecture: 2,
  available: 1,
};

const normalize = (v: string) => v.replace(/[ヶヵ]/g, "ケ");

/**
 * 店が募集の地元か。店の area は「千葉県船橋市」のような主な出店エリア、
 * availableAreas は出店できる県の JSON 配列。
 */
export function localLevel(
  store: { area: string | null; availableAreas: string | null },
  event: { area: string; city: string | null }
): LocalLevel {
  const area = normalize(store.area ?? "");
  if (event.city && area.includes(normalize(event.city))) return "city";
  if (area.includes(event.area)) return "prefecture";
  if (store.availableAreas) {
    try {
      const list: unknown = JSON.parse(store.availableAreas);
      if (Array.isArray(list) && list.includes(event.area)) return "available";
    } catch {
      // 壊れた値は無視する
    }
  }
  return null;
}

export type PopularitySignals = {
  favorites: number; // お気に入りに入れている人
  checkIns: number; // 来店のチェックイン
  reviews: number; // レビュー
  pastEvents: number; // てんむすびで出店が決まり、開催を終えたイベントの数
};

/**
 * 人気・実績の点数。数がまだ少ないうちは、実際に出店した回数を重く見る
 * （お気に入りやチェックインは使われ始めたばかりで、差がつきにくいため）。
 */
export function popularityScore(s: PopularitySignals) {
  return s.pastEvents * 3 + s.favorites * 2 + s.reviews * 2 + s.checkIns;
}

export function compareCandidates(
  a: { follows: boolean; local: LocalLevel; score: number },
  b: { follows: boolean; local: LocalLevel; score: number }
) {
  if (a.follows !== b.follows) return a.follows ? -1 : 1;
  const la = a.local ? LOCAL_RANK[a.local] : 0;
  const lb = b.local ? LOCAL_RANK[b.local] : 0;
  if (la !== lb) return lb - la;
  return b.score - a.score;
}
