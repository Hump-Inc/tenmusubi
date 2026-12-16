"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Users,
  MessageCircle,
  FileCheck2,
  Store as StoreIcon,
  Inbox,
  UserPlus,
  ChevronDown,
  ChevronUp,
  NotebookPen,
  CheckSquare,
  ClipboardList,
} from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApplicantSpecList, FitBadges } from "@/components/events/ApplicantSpecList";
import type { ApplicationSnapshot } from "@/lib/eventApplicationSnapshot";
import { Textarea } from "@/components/ui/textarea";
import { PolicyAgreement } from "@/components/events/PolicyAgreement";
import { OrganizerNoteEditor } from "@/components/events/OrganizerNoteEditor";
import { BroadcastDialog } from "@/components/events/BroadcastDialog";
import {
  OffsiteVendorsSection,
  type OffsiteVendor,
} from "@/components/events/OffsiteVendorsSection";

interface Row {
  id: string;
  kind: string;
  status: string;
  message: string | null;
  createdAt: string;
  lastMessageAt: string | null;
  hasUnread: boolean;
  organizerNote: string | null;
  disclosureCount: number;
  messageCount: number;
  store: {
    id: string;
    name: string;
    category: string | null;
    images: { id: string; url: string }[];
  };
  snapshot: ApplicationSnapshot | null;
  fit: { label: string; ok: boolean; detail: string }[];
}

const STATUS_LABEL: Record<string, string> = {
  open: "やり取り中",
  confirmed: "出店決定",
  rejected: "見送り",
  withdrawn: "取り下げ",
};
const STATUS_STYLE: Record<string, string> = {
  open: "bg-blue-100 text-blue-700 hover:bg-blue-100",
  confirmed: "bg-green-100 text-green-700 hover:bg-green-100",
  rejected: "bg-gray-100 text-gray-600 hover:bg-gray-100",
  withdrawn: "bg-gray-100 text-gray-600 hover:bg-gray-100",
};

function formatDate(value: string): string {
  const d = new Date(value);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export default function EventApplicationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data: session, status } = useSession();
  const router = useRouter();

  const [rows, setRows] = useState<Row[]>([]);
  const [eventTitle, setEventTitle] = useState("");
  const [stats, setStats] = useState<Record<string, number | null>>({});
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [isOwner, setIsOwner] = useState(false);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [weatherRefundPercent, setWeatherRefundPercent] = useState<number | null>(null);
  const [offsite, setOffsite] = useState<OffsiteVendor[]>([]);
  const [eventEnded, setEventEnded] = useState(false);

  // まとめて結果を出す（Google フォーム型の選考の置き換え。2026-12-11 MTG）
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkNote, setBulkNote] = useState("");
  const [bulkPolicyAgreed, setBulkPolicyAgreed] = useState(false);
  const [bulkWorking, setBulkWorking] = useState<"confirmed" | "rejected" | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [res, offRes] = await Promise.all([
        fetch(`/api/events/${id}/applications`),
        fetch(`/api/events/${id}/offsite-vendors`),
      ]);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "取得に失敗しました");
        return;
      }
      setRows(data.applications);
      setEventTitle(data.event.title);
      setStats(data.stats);
      setIsOwner(data.isOwner === true);
      setPaymentsEnabled(data.paymentsEnabled === true);
      setWeatherRefundPercent(data.event.weatherRefundPercent ?? null);
      setEventEnded(new Date(data.event.endAt) <= new Date());
      if (offRes.ok) setOffsite((await offRes.json()).vendors);
      setSelected(new Set());
    } catch {
      setError("取得に失敗しました");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  async function bulkChange(next: "confirmed" | "rejected") {
    const label = next === "confirmed" ? "出店決定" : "見送り";
    if (!window.confirm(`選んだ ${selected.size} 店を「${label}」にして、結果を知らせます。よろしいですか？`)) {
      return;
    }
    setBulkWorking(next);
    setError("");
    try {
      const res = await fetch(`/api/events/${id}/applications/bulk-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: [...selected],
          status: next,
          note: bulkNote,
          policyAgreed: next === "confirmed" && bulkPolicyAgreed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "更新に失敗しました");
        return;
      }
      setNotice(
        `${data.changed}店を「${label}」にしました` +
          (data.awaitingReply > 0
            ? `。スカウトの返事を待っている${data.awaitingReply}店は、出店内容が届いてから決めてください`
            : "")
      );
      setBulkNote("");
      setBulkPolicyAgreed(false);
      await load();
    } catch {
      setError("更新に失敗しました");
    } finally {
      setBulkWorking(null);
    }
  }

  function toggle(appId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) next.delete(appId);
      else next.add(appId);
      return next;
    });
  }

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login?callbackUrl=/events/${id}/applications`);
      return;
    }
    if (status === "authenticated") load();
  }, [status, router, id, load]);

  if (status === "loading" || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }
  if (!session) return null;

  const visible = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const selectableVisible = isOwner ? visible.filter((r) => r.status === "open") : [];
  const confirmedCount = rows.filter((r) => r.status === "confirmed").length;
  const activeCount = rows.filter((r) => r.status === "open" || r.status === "confirmed").length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 py-8">
        <div className="container mx-auto px-4 max-w-3xl">
          <Link
            href={`/events/${id}`}
            className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            募集ページに戻る
          </Link>

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Users className="h-6 w-6 text-orange-500" />
                出店者の管理
              </h1>
              <p className="text-sm text-gray-600 mt-1 truncate">{eventTitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {eventEnded && (
                <Button size="sm" variant="outline" className="rounded-full" asChild>
                  <Link href={`/events/${id}/survey`}>
                    <ClipboardList className="mr-1 h-4 w-4" />
                    開催後アンケート
                  </Link>
                </Button>
              )}
              {isOwner && (
                <BroadcastDialog
                  eventId={id}
                  confirmedCount={confirmedCount}
                  activeCount={activeCount}
                  onSent={(n) => {
                    setNotice(`${n}店に送りました`);
                    load();
                  }}
                />
              )}
              <Button size="sm" className="rounded-full" asChild>
                <Link href={`/events/${id}/scout`}>
                  <UserPlus className="mr-1 h-4 w-4" />
                  出店者をスカウト
                </Link>
              </Button>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべて</SelectItem>
                <SelectItem value="open">やり取り中</SelectItem>
                <SelectItem value="confirmed">出店決定</SelectItem>
                <SelectItem value="rejected">見送り</SelectItem>
              </SelectContent>
            </Select>
            </div>
          </div>

          {error && (
            <div className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>
          )}
          {notice && (
            <div className="mb-6 rounded-xl bg-green-50 p-4 text-sm text-green-700">{notice}</div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              ["応募", stats.total],
              ["やり取り中", stats.open],
              ["出店決定", stats.confirmed],
              ["募集枠", stats.slots],
            ].map(([label, value]) => (
              <Card key={String(label)} className="rounded-2xl border-0 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-xs text-gray-500 mb-1">{label}</p>
                  <p className="text-2xl font-bold text-gray-900">{value ?? "—"}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {selectableVisible.length > 0 && (
            <div className="mb-3 flex items-center justify-between gap-2 text-sm text-gray-600">
              <button
                type="button"
                className="inline-flex items-center gap-1 hover:text-gray-900"
                onClick={() =>
                  setSelected(
                    selectableVisible.every((r) => selected.has(r.id))
                      ? new Set()
                      : new Set(selectableVisible.map((r) => r.id))
                  )
                }
              >
                <CheckSquare className="h-4 w-4" />
                {selectableVisible.every((r) => selected.has(r.id))
                  ? "選択をすべて外す"
                  : "やり取り中をすべて選ぶ"}
              </button>
              <span>{selected.size > 0 ? `${selected.size}店を選択中` : "選んでまとめて結果を出せます"}</span>
            </div>
          )}

          {selected.size > 0 && (
            <Card className="mb-4 rounded-2xl border border-orange-200 shadow-sm">
              <CardContent className="p-5 space-y-3">
                <p className="text-sm font-medium text-gray-900">
                  選んだ {selected.size} 店にまとめて結果を知らせる
                </p>
                <Textarea
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="ひとこと（任意）。例: たくさんのご応募ありがとうございました。"
                  className="text-sm"
                />
                {paymentsEnabled && (
                  <PolicyAgreement
                    role="organizer"
                    weatherRefundPercent={weatherRefundPercent}
                    agreed={bulkPolicyAgreed}
                    onChange={setBulkPolicyAgreed}
                  />
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={bulkWorking !== null}
                    onClick={() => bulkChange("rejected")}
                  >
                    {bulkWorking === "rejected" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
                    見送りにする
                  </Button>
                  <Button
                    size="sm"
                    className="rounded-full"
                    disabled={bulkWorking !== null || (paymentsEnabled && !bulkPolicyAgreed)}
                    onClick={() => bulkChange("confirmed")}
                  >
                    {bulkWorking === "confirmed" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
                    出店決定にする
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {visible.length === 0 ? (
            <Card className="rounded-2xl border-0 shadow-sm">
              <CardContent className="p-12 text-center">
                <Inbox className="h-10 w-10 mx-auto text-gray-300 mb-4" />
                <p className="text-sm text-gray-500">
                  {rows.length === 0
                    ? "まだ応募がありません"
                    : "この条件に該当する応募はありません"}
                </p>
              </CardContent>
            </Card>
          ) : (
            <ul className="space-y-3">
              {visible.map((r) => (
                <li key={r.id}>
                  <Card className="rounded-2xl border-0 shadow-sm">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start gap-3">
                        {isOwner && r.status === "open" && (
                          <input
                            type="checkbox"
                            className="mt-5 h-4 w-4 shrink-0 accent-orange-500"
                            checked={selected.has(r.id)}
                            onChange={() => toggle(r.id)}
                            aria-label={`${r.store.name}を選ぶ`}
                          />
                        )}
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                          {r.store.images[0]?.url ? (
                            <Image
                              src={r.store.images[0].url}
                              alt=""
                              fill
                              className="object-cover"
                              sizes="56px"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center">
                              <StoreIcon className="h-5 w-5 text-gray-300" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-gray-900">{r.store.name}</p>
                            {r.kind === "scout" && (
                              <Badge variant="outline" className="font-normal">
                                {r.snapshot ? "スカウト" : "スカウト・返事待ち"}
                              </Badge>
                            )}
                            <Badge className={STATUS_STYLE[r.status] ?? ""}>
                              {STATUS_LABEL[r.status] ?? r.status}
                            </Badge>
                            {r.hasUnread && (
                              <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-medium text-white">
                                新着
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {r.store.category || "業種未設定"} ・ {formatDate(r.createdAt)}{" "}
                            {r.kind === "scout" ? "声かけ" : "応募"}
                            {r.lastMessageAt && ` ・ 最終連絡 ${formatDate(r.lastMessageAt)}`}
                          </p>
                          <div className="mt-2">
                            <FitBadges fit={r.fit} />
                          </div>
                        </div>
                      </div>

                      {r.organizerNote && noteOpen !== r.id && (
                        <p className="flex gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900 whitespace-pre-wrap">
                          <NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span className="line-clamp-2">{r.organizerNote}</span>
                        </p>
                      )}

                      {r.message && (
                        <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700 whitespace-pre-wrap line-clamp-3">
                          {r.message}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="h-3 w-3" />
                            {r.messageCount}件
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileCheck2 className="h-3 w-3" />
                            {r.disclosureCount > 0
                              ? `書類 ${r.disclosureCount}件が開示中`
                              : "書類は未開示"}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {isOwner && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="rounded-full"
                              onClick={() => setNoteOpen(noteOpen === r.id ? null : r.id)}
                            >
                              <NotebookPen className="mr-1 h-3.5 w-3.5" />
                              メモ
                            </Button>
                          )}
                          {r.snapshot && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="rounded-full"
                              onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                            >
                              条件
                              {expanded === r.id ? (
                                <ChevronUp className="ml-1 h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="ml-1 h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                          <Button variant="outline" size="sm" className="rounded-full" asChild>
                            <Link href={`/events/applications/${r.id}`}>やり取りを見る</Link>
                          </Button>
                        </div>
                      </div>

                      {noteOpen === r.id && (
                        <div className="border-t border-gray-100 pt-4">
                          <OrganizerNoteEditor
                            applicationId={r.id}
                            initialNote={r.organizerNote}
                            onSaved={(note) =>
                              setRows((prev) =>
                                prev.map((x) => (x.id === r.id ? { ...x, organizerNote: note } : x))
                              )
                            }
                          />
                        </div>
                      )}

                      {expanded === r.id && r.snapshot && (
                        <div className="border-t border-gray-100 pt-4">
                          <ApplicantSpecList snapshot={r.snapshot} fit={r.fit} />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-10">
            <OffsiteVendorsSection
              eventId={id}
              vendors={offsite}
              canEdit={isOwner}
              onChange={(next) => {
                const before = offsite.filter((v) => v.status === "confirmed").length;
                const after = next.filter((v) => v.status === "confirmed").length;
                setOffsite(next);
                setStats((prev) => ({ ...prev, confirmed: (prev.confirmed ?? 0) + after - before }));
              }}
            />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
