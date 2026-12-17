/**
 * 開催後アンケートの選択肢・入力の検証・集計（2026-12-11 MTG）。
 * 画面（ブラウザ）からも読み込むので、データベースやメールの処理はここに置かない。
 * 依頼の送信は src/lib/eventSurvey.ts。
 */

export const SALES_BANDS = [
  { id: "under_10k", label: "1万円未満" },
  { id: "10k_30k", label: "1万〜3万円" },
  { id: "30k_50k", label: "3万〜5万円" },
  { id: "50k_100k", label: "5万〜10万円" },
  { id: "100k_200k", label: "10万〜20万円" },
  { id: "over_200k", label: "20万円以上" },
] as const;

export const TURNOUT_OPTIONS = [
  { id: "much_less", label: "かなり少なかった" },
  { id: "less", label: "やや少なかった" },
  { id: "as_expected", label: "期待どおり" },
  { id: "more", label: "やや多かった" },
  { id: "much_more", label: "かなり多かった" },
] as const;

export const FEE_OPTIONS = [
  { id: "cheap", label: "安い" },
  { id: "fair", label: "妥当" },
  { id: "expensive", label: "高い" },
] as const;

export const WANT_AGAIN_OPTIONS = [
  { id: "yes", label: "ぜひ出たい" },
  { id: "maybe", label: "条件次第" },
  { id: "no", label: "出ない" },
] as const;

type Option = { id: string; label: string };

export function optionLabel(options: readonly Option[], id: string | null | undefined) {
  return options.find((o) => o.id === id)?.label ?? null;
}

/**
 * 回答を受け付ける期間（開催の終了から）。古い募集にいつまでも答えられないようにする。
 * 当初30日だったが、そこまで書き直せる必要はないとの指摘で7日に（2026-12-17 MTG）
 */
export const SURVEY_OPEN_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export const SURVEY_COMMENT_MAX = 1000;
const CUSTOMER_COUNT_MAX = 100000;

export function surveyClosesAt(endAt: Date) {
  return new Date(endAt.getTime() + SURVEY_OPEN_DAYS * DAY);
}

/** この応募がいまアンケートに答えられるか */
export function canAnswerSurvey(
  application: { status: string },
  event: { endAt: Date; status: string; cancelledAt?: Date | null },
  now = new Date()
) {
  return (
    application.status === "confirmed" &&
    event.status !== "cancelled" &&
    !event.cancelledAt &&
    event.endAt <= now &&
    now <= surveyClosesAt(event.endAt)
  );
}

export type SurveyInput = {
  customerCount: number | null;
  salesBand: string | null;
  turnout: string;
  feeFeeling: string;
  wantAgain: string;
  comment: string | null;
};

function pick(options: readonly Option[], value: unknown) {
  return typeof value === "string" && options.some((o) => o.id === value) ? value : null;
}

export function parseSurvey(input: unknown): { data: SurveyInput } | { error: string } {
  if (!input || typeof input !== "object") return { error: "入力が正しくありません" };
  const body = input as Record<string, unknown>;

  let customerCount: number | null = null;
  if (body.customerCount !== null && body.customerCount !== undefined && body.customerCount !== "") {
    const n = Number(body.customerCount);
    if (!Number.isInteger(n) || n < 0 || n > CUSTOMER_COUNT_MAX) {
      return { error: "客数・販売数は0以上の整数で入力してください" };
    }
    customerCount = n;
  }

  const salesBand =
    body.salesBand === null || body.salesBand === undefined || body.salesBand === ""
      ? null
      : pick(SALES_BANDS, body.salesBand);
  if (body.salesBand && !salesBand) return { error: "売上の目安が正しくありません" };

  const turnout = pick(TURNOUT_OPTIONS, body.turnout);
  if (!turnout) return { error: "集客について選んでください" };
  const feeFeeling = pick(FEE_OPTIONS, body.feeFeeling);
  if (!feeFeeling) return { error: "出店料について選んでください" };
  const wantAgain = pick(WANT_AGAIN_OPTIONS, body.wantAgain);
  if (!wantAgain) return { error: "次回の出店について選んでください" };

  const comment =
    typeof body.comment === "string" && body.comment.trim()
      ? body.comment.trim().slice(0, SURVEY_COMMENT_MAX)
      : null;

  return { data: { customerCount, salesBand, turnout, feeFeeling, wantAgain, comment } };
}

type ResponseRow = {
  customerCount: number | null;
  salesBand: string | null;
  turnout: string;
  feeFeeling: string;
  wantAgain: string;
};

function countBy(rows: ResponseRow[], key: keyof ResponseRow, options: readonly Option[]) {
  return options.map((o) => ({
    id: o.id,
    label: o.label,
    count: rows.filter((r) => r[key] === o.id).length,
  }));
}

function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** 回答の集計。全体と業種ごとに同じ形で出す */
export function summarizeSurvey(rows: ResponseRow[]) {
  const counts = rows.map((r) => r.customerCount).filter((n): n is number => n !== null);
  return {
    responses: rows.length,
    customerCount: {
      answered: counts.length,
      median: median(counts),
      average: counts.length ? Math.round(counts.reduce((a, b) => a + b, 0) / counts.length) : null,
    },
    salesBand: countBy(rows, "salesBand", SALES_BANDS),
    salesBandUnanswered: rows.filter((r) => !r.salesBand).length,
    turnout: countBy(rows, "turnout", TURNOUT_OPTIONS),
    feeFeeling: countBy(rows, "feeFeeling", FEE_OPTIONS),
    wantAgain: countBy(rows, "wantAgain", WANT_AGAIN_OPTIONS),
  };
}

export type SurveySummary = ReturnType<typeof summarizeSurvey>;
