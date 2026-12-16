"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, ClipboardList, Send, MessageSquareQuote } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FEE_OPTIONS,
  SALES_BANDS,
  TURNOUT_OPTIONS,
  WANT_AGAIN_OPTIONS,
  optionLabel,
  type SurveySummary,
} from "@/lib/eventSurveyOptions";
import { formatEventDate, formatFee } from "@/lib/eventFormat";

interface ResultData {
  isOwner: boolean;
  event: {
    id: string;
    title: string;
    startAt: string;
    endAt: string;
    status: string;
    exhibitFee: number;
    surveyRequestedAt: string | null;
  };
  closesAt: string;
  canRequest: boolean;
  confirmedCount: number;
  summary: SurveySummary;
  byCategory: { category: string; summary: SurveySummary }[];
  responses: {
    id: string;
    applicationId: string;
    store: { id: string; name: string; category: string | null };
    customerCount: number | null;
    salesBand: string | null;
    turnout: string;
    feeFeeling: string;
    wantAgain: string;
    comment: string | null;
  }[];
  unanswered: { applicationId: string; store: { id: string; name: string } }[];
}

function formatDay(value: string) {
  const d = new Date(value);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 選択肢ごとの件数を横棒で出す */
function Bars({ title, items, total }: { title: string; items: { id: string; label: string; count: number }[]; total: number }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-gray-900">{title}</p>
      <ul className="space-y-1.5">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 text-xs">
            <span className="w-24 shrink-0 text-gray-600">{i.label}</span>
            <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-gray-100">
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-orange-400"
                style={{ width: total ? `${(i.count / total) * 100}%` : 0 }}
              />
            </span>
            <span className="w-8 shrink-0 text-right tabular-nums text-gray-700">{i.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SummaryBlock({ summary }: { summary: SurveySummary }) {
  const n = summary.responses;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-gray-50 p-3">
          <p className="text-xs text-gray-500">回答</p>
          <p className="text-xl font-bold text-gray-900">{n}件</p>
        </div>
        <div className="rounded-xl bg-gray-50 p-3">
          <p className="text-xs text-gray-500">客数・販売数（中央値）</p>
          <p className="text-xl font-bold text-gray-900">
            {summary.customerCount.median ?? "—"}
          </p>
        </div>
        <div className="rounded-xl bg-gray-50 p-3">
          <p className="text-xs text-gray-500">客数・販売数（平均）</p>
          <p className="text-xl font-bold text-gray-900">
            {summary.customerCount.average ?? "—"}
          </p>
        </div>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Bars title="出店料について" items={summary.feeFeeling} total={n} />
        <Bars title="次回も出店したいか" items={summary.wantAgain} total={n} />
        <Bars title="集客（期待と比べて）" items={summary.turnout} total={n} />
        <div className="space-y-1">
          <Bars title="売上の目安" items={summary.salesBand} total={n} />
          {summary.salesBandUnanswered > 0 && (
            <p className="text-xs text-gray-500">答えない: {summary.salesBandUnanswered}件</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EventSurveyResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { status } = useSession();
  const router = useRouter();

  const [data, setData] = useState<ResultData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("all");

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/events/${id}/survey`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "取得に失敗しました");
        return;
      }
      setData(json);
    } catch {
      setError("取得に失敗しました");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/events/${id}/survey`);
      return;
    }
    if (status === "authenticated") load();
  }, [status, router, id, load]);

  async function requestNow() {
    setIsSending(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${id}/survey`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "送信に失敗しました");
        return;
      }
      setNotice(`${json.sent}店にアンケートのお願いを送りました`);
      await load();
    } catch {
      setError("送信に失敗しました");
    } finally {
      setIsSending(false);
    }
  }

  if (status === "loading" || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const ended = data ? new Date(data.event.endAt) <= new Date() : false;
  const current =
    !data || tab === "all"
      ? data?.summary
      : data.byCategory.find((c) => c.category === tab)?.summary;
  const shownResponses =
    !data || tab === "all"
      ? data?.responses ?? []
      : data.responses.filter((r) => (r.store.category || "業種未設定") === tab);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4 max-w-3xl">
          <Link
            href={`/events/${id}/applications`}
            className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            出店者の管理に戻る
          </Link>

          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-orange-500" />
            開催後アンケート
          </h1>

          {error && <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {notice && <div className="mt-6 rounded-xl bg-green-50 p-4 text-sm text-green-700">{notice}</div>}

          {data && (
            <>
              <p className="text-sm text-gray-600 mt-1">
                {data.event.title}（{formatEventDate(data.event.startAt, data.event.endAt)}・出店料 {formatFee(data.event.exhibitFee)}）
              </p>

              <Card className="mt-6 rounded-2xl border-0 shadow-sm">
                <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
                  {!ended ? (
                    <p>開催が終わった翌朝、出店が決まった店へ自動でアンケートのお願いが届きます。</p>
                  ) : data.event.surveyRequestedAt ? (
                    <p>
                      {formatDay(data.event.surveyRequestedAt)}にお願いを送りました。
                      回答 {data.responses.length} / {data.confirmedCount}店（{formatDay(data.closesAt)}まで受付）
                    </p>
                  ) : (
                    <p>まだお願いを送っていません。明朝に自動で送られます。</p>
                  )}
                  {data.canRequest && (
                    <Button size="sm" className="rounded-full" onClick={requestNow} disabled={isSending}>
                      {isSending ? (
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="mr-1 h-4 w-4" />
                      )}
                      今すぐお願いを送る
                    </Button>
                  )}
                </CardContent>
              </Card>

              {data.responses.length > 0 && current && (
                <>
                  {data.byCategory.length > 1 && (
                    <div className="mt-6 flex flex-wrap gap-2">
                      {["all", ...data.byCategory.map((c) => c.category)].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setTab(c)}
                          className={`rounded-full border px-4 py-1.5 text-sm ${
                            tab === c
                              ? "border-orange-500 bg-orange-50 font-medium text-orange-700"
                              : "border-gray-200 bg-white text-gray-700"
                          }`}
                        >
                          {c === "all" ? "すべて" : c}
                        </button>
                      ))}
                    </div>
                  )}

                  <Card className="mt-4 rounded-2xl border-0 shadow-sm">
                    <CardContent className="p-5">
                      <SummaryBlock summary={current} />
                    </CardContent>
                  </Card>

                  <h2 className="mt-8 mb-3 text-lg font-bold text-gray-900">店ごとの回答</h2>
                  <ul className="space-y-3">
                    {shownResponses.map((r) => (
                      <li key={r.id}>
                        <Card className="rounded-2xl border-0 shadow-sm">
                          <CardContent className="p-5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-bold text-gray-900">
                                {r.store.name}
                                <span className="ml-2 text-xs font-normal text-gray-500">
                                  {r.store.category || "業種未設定"}
                                </span>
                              </p>
                              <Link
                                href={`/events/applications/${r.applicationId}`}
                                className="text-xs text-orange-600 hover:underline"
                              >
                                やり取りを見る
                              </Link>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs">
                              <Badge variant="outline" className="font-normal">
                                客数 {r.customerCount ?? "—"}
                              </Badge>
                              <Badge variant="outline" className="font-normal">
                                売上 {optionLabel(SALES_BANDS, r.salesBand) ?? "回答なし"}
                              </Badge>
                              <Badge variant="outline" className="font-normal">
                                集客 {optionLabel(TURNOUT_OPTIONS, r.turnout)}
                              </Badge>
                              <Badge variant="outline" className="font-normal">
                                出店料 {optionLabel(FEE_OPTIONS, r.feeFeeling)}
                              </Badge>
                              <Badge variant="outline" className="font-normal">
                                次回 {optionLabel(WANT_AGAIN_OPTIONS, r.wantAgain)}
                              </Badge>
                            </div>
                            {r.comment && (
                              <p className="flex gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700 whitespace-pre-wrap">
                                <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                                {r.comment}
                              </p>
                            )}
                          </CardContent>
                        </Card>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {data.unanswered.length > 0 && data.event.surveyRequestedAt && (
                <div className="mt-8">
                  <h2 className="mb-2 text-sm font-bold text-gray-900">まだ回答していない店</h2>
                  <p className="text-sm text-gray-600">
                    {data.unanswered.map((u) => u.store.name).join("、")}
                  </p>
                </div>
              )}

              <p className="mt-8 text-xs text-gray-500">
                てんむすびの外で集めた出店者には届きません。回答は出店者が店名つきで送ったものです。
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
