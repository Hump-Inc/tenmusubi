/**
 * てんむすびの外で集めた出店者（EventOffsiteVendor）の入力の整え方。
 * LINE・Instagram の DM・電話で話した店も、応募と同じ一覧で「誰が出るか」を
 * 管理できるようにするためのもの（2026-12-11 MTG）。
 */
export const OFFSITE_STATUSES = ["contacting", "considering", "confirmed", "declined"] as const;
export type OffsiteStatus = (typeof OFFSITE_STATUSES)[number];

export const OFFSITE_STATUS_LABEL: Record<OffsiteStatus, string> = {
  contacting: "声かけ中",
  considering: "検討中",
  confirmed: "出店決定",
  declined: "辞退・見送り",
};

export const OFFSITE_CHANNELS = ["line", "instagram", "phone", "email", "other"] as const;
export type OffsiteChannel = (typeof OFFSITE_CHANNELS)[number];

export const OFFSITE_CHANNEL_LABEL: Record<OffsiteChannel, string> = {
  line: "LINE",
  instagram: "Instagram",
  phone: "電話",
  email: "メール",
  other: "その他",
};

const LIMITS = { name: 100, category: 50, contact: 200, note: 2000 };

export type OffsiteVendorInput = {
  name?: string;
  category?: string | null;
  channel?: OffsiteChannel | null;
  contact?: string | null;
  status?: OffsiteStatus;
  note?: string | null;
};

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

/**
 * 受け取った値を整える。partial=true（更新）のときは送られてきた項目だけ返す。
 * 不正な値はエラーの文言を返す。
 */
export function parseOffsiteVendor(
  input: unknown,
  partial: boolean
): { data: OffsiteVendorInput } | { error: string } {
  if (!input || typeof input !== "object") return { error: "入力が正しくありません" };
  const body = input as Record<string, unknown>;
  const data: OffsiteVendorInput = {};

  if (!partial || "name" in body) {
    const name = text(body.name, LIMITS.name);
    if (!name) return { error: "店名を入力してください" };
    data.name = name;
  }
  if ("category" in body) data.category = text(body.category, LIMITS.category);
  if ("contact" in body) data.contact = text(body.contact, LIMITS.contact);
  if ("note" in body) data.note = text(body.note, LIMITS.note);
  if ("channel" in body) {
    if (body.channel === null || body.channel === "") data.channel = null;
    else if (OFFSITE_CHANNELS.includes(body.channel as OffsiteChannel)) {
      data.channel = body.channel as OffsiteChannel;
    } else return { error: "連絡手段が正しくありません" };
  }
  if ("status" in body) {
    if (!OFFSITE_STATUSES.includes(body.status as OffsiteStatus)) {
      return { error: "状態が正しくありません" };
    }
    data.status = body.status as OffsiteStatus;
  }
  return { data };
}
