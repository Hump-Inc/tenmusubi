"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, ClipboardList, CheckCircle2 } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FEE_OPTIONS,
  SALES_BANDS,
  SURVEY_COMMENT_MAX,
  TURNOUT_OPTIONS,
  WANT_AGAIN_OPTIONS,
} from "@/lib/eventSurveyOptions";
import { formatEventDate } from "@/lib/eventFormat";

interface SurveyData {
  role: "vendor" | "organizer" | "admin";
  application: {
    id: string;
    status: string;
    store: { id: string; name: string };
    event: {
      id: string;
      title: string;
      startAt: string;
      endAt: string;
      organizer: { orgName: string };
    };
  };
  canAnswer: boolean;
  closesAt: string;
  response: {
    customerCount: number | null;
    salesBand: string | null;
    turnout: string;
    feeFeeling: string;
    wantAgain: string;
    comment: string | null;
  } | null;
}

type Form = {
  customerCount: string;
  salesBand: string;
  turnout: string;
  feeFeeling: string;
  wantAgain: string;
  comment: string;
};

/** 選択肢をボタンの並びで出す（スマホで押しやすいように） */
function Choice({
  name,
  options,
  value,
  onChange,
  disabled,
}: {
  name: string;
  options: readonly { id: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={`rounded-full border px-4 py-2 text-sm transition-colors ${
            value === o.id
              ? "border-orange-500 bg-orange-50 font-medium text-orange-700"
              : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
          } disabled:opacity-60`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function formatDay(value: string) {
  const d = new Date(value);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export default function SurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { status } = useSession();
  const router = useRouter();

  const [data, setData] = useState<SurveyData | null>(null);
  const [form, setForm] = useState<Form>({
    customerCount: "",
    salesBand: "",
    turnout: "",
    feeFeeling: "",
    wantAgain: "",
    comment: "",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/applications/${id}/survey`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "取得に失敗しました");
        return;
      }
      setData(json);
      if (json.response) {
        const r = json.response;
        setForm({
          customerCount: r.customerCount === null ? "" : String(r.customerCount),
          salesBand: r.salesBand ?? "",
          turnout: r.turnout,
          feeFeeling: r.feeFeeling,
          wantAgain: r.wantAgain,
          comment: r.comment ?? "",
        });
      }
    } catch {
      setError("取得に失敗しました");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/events/applications/${id}/survey`);
      return;
    }
    if (status === "authenticated") load();
  }, [status, router, id, load]);

  async function submit() {
    setIsSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/applications/${id}/survey`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customerCount: form.customerCount === "" ? null : Number(form.customerCount),
          salesBand: form.salesBand || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "送信に失敗しました");
        return;
      }
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch {
      setError("送信に失敗しました");
    } finally {
      setIsSaving(false);
    }
  }

  if (status === "loading" || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const set = (key: keyof Form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));
  const readOnly = !data?.canAnswer;
  const complete = !!form.turnout && !!form.feeFeeling && !!form.wantAgain;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4 max-w-2xl">
          <Link
            href={`/events/applications/${id}`}
            className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            やり取りに戻る
          </Link>

          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-orange-500" />
            開催後アンケート
          </h1>

          {!data ? (
            <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>
          ) : (
            <>
              <p className="text-sm text-gray-600 mt-1">
                {data.application.event.title}（{formatEventDate(data.application.event.startAt, data.application.event.endAt)}）
              </p>

              {done ? (
                <Card className="mt-6 rounded-2xl border-0 shadow-sm bg-green-50">
                  <CardContent className="p-6 flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
                    <div className="space-y-3">
                      <p className="font-medium text-green-900">ご回答ありがとうございました</p>
                      <p className="text-sm text-green-800">
                        {data.application.event.organizer.orgName}に届きました。
                        {formatDay(data.closesAt)}までは書き直せます。
                      </p>
                      <Button size="sm" variant="outline" className="rounded-full bg-white" asChild>
                        <Link href={`/events/applications/${id}`}>やり取りに戻る</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <p className="mt-4 rounded-xl bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
                    回答は<b>{data.application.store.name}</b>の名前つきで
                    {data.application.event.organizer.orgName}に届き、次回の開催（出店料や出店者の組み合わせ）の参考になります。
                    売上は答えなくてもかまいません。
                  </p>

                  {readOnly && (
                    <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                      {data.role !== "vendor"
                        ? "アンケートに答えられるのは出店者だけです。"
                        : data.application.status !== "confirmed"
                          ? "出店が決まった募集だけが対象です。"
                          : new Date(data.application.event.endAt) > new Date()
                            ? "開催が終わってから答えられます。"
                            : "回答の受付は終わりました。"}
                    </div>
                  )}

                  <Card className="mt-6 rounded-2xl border-0 shadow-sm">
                    <CardContent className="p-6 space-y-7">
                      <div className="space-y-2">
                        <Label htmlFor="sv-count">客数・販売数（おおよそ）</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            id="sv-count"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            className="w-32"
                            value={form.customerCount}
                            disabled={readOnly}
                            onChange={(e) => set("customerCount")(e.target.value)}
                          />
                          <span className="text-sm text-gray-600">人・個</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>売上の目安（任意）</Label>
                        <Choice
                          name="売上の目安"
                          options={[...SALES_BANDS, { id: "", label: "答えない" }]}
                          value={form.salesBand}
                          onChange={set("salesBand")}
                          disabled={readOnly}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>集客は期待と比べてどうでしたか＊</Label>
                        <Choice name="集客" options={TURNOUT_OPTIONS} value={form.turnout}
                          onChange={set("turnout")} disabled={readOnly} />
                      </div>

                      <div className="space-y-2">
                        <Label>出店料はどう感じましたか＊</Label>
                        <Choice name="出店料" options={FEE_OPTIONS} value={form.feeFeeling}
                          onChange={set("feeFeeling")} disabled={readOnly} />
                      </div>

                      <div className="space-y-2">
                        <Label>次回も出店したいですか＊</Label>
                        <Choice name="次回の出店" options={WANT_AGAIN_OPTIONS} value={form.wantAgain}
                          onChange={set("wantAgain")} disabled={readOnly} />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="sv-comment">主催者へのひとこと（任意）</Label>
                        <Textarea
                          id="sv-comment"
                          rows={4}
                          maxLength={SURVEY_COMMENT_MAX}
                          value={form.comment}
                          disabled={readOnly}
                          placeholder="例: 搬入の案内がわかりやすかったです。お昼過ぎに来場者が減ったので、午後のイベントがあると嬉しいです。"
                          onChange={(e) => set("comment")(e.target.value)}
                        />
                      </div>

                      {error && <p className="text-sm text-red-600">{error}</p>}

                      {!readOnly && (
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs text-gray-500">{formatDay(data.closesAt)}まで受け付けています</p>
                          <Button className="rounded-full" onClick={submit} disabled={isSaving || !complete}>
                            {isSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                            {data.response ? "回答を更新する" : "回答を送る"}
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
