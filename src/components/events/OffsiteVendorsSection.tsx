"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2, Pencil, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  OFFSITE_CHANNELS,
  OFFSITE_CHANNEL_LABEL,
  OFFSITE_STATUSES,
  OFFSITE_STATUS_LABEL,
  type OffsiteChannel,
  type OffsiteStatus,
} from "@/lib/offsiteVendor";

export interface OffsiteVendor {
  id: string;
  name: string;
  category: string | null;
  channel: OffsiteChannel | null;
  contact: string | null;
  status: OffsiteStatus;
  note: string | null;
  updatedAt: string;
}

const STATUS_STYLE: Record<OffsiteStatus, string> = {
  contacting: "bg-amber-100 text-amber-800 hover:bg-amber-100",
  considering: "bg-blue-100 text-blue-700 hover:bg-blue-100",
  confirmed: "bg-green-100 text-green-700 hover:bg-green-100",
  declined: "bg-gray-100 text-gray-600 hover:bg-gray-100",
};

type Form = {
  name: string;
  category: string;
  channel: OffsiteChannel | "";
  contact: string;
  status: OffsiteStatus;
  note: string;
};

const EMPTY: Form = {
  name: "",
  category: "",
  channel: "",
  contact: "",
  status: "contacting",
  note: "",
};

function toForm(v: OffsiteVendor): Form {
  return {
    name: v.name,
    category: v.category ?? "",
    channel: v.channel ?? "",
    contact: v.contact ?? "",
    status: v.status,
    note: v.note ?? "",
  };
}

/**
 * てんむすびの外（LINE・Instagram の DM・電話など）で集めた出店者。
 * 応募と同じ画面で「誰が出るか」「どこまで話したか」を管理する（2026-12-11 MTG）。
 */
export function OffsiteVendorsSection({
  eventId,
  vendors,
  canEdit,
  onChange,
}: {
  eventId: string;
  vendors: OffsiteVendor[];
  canEdit: boolean;
  onChange: (vendors: OffsiteVendor[]) => void;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  function startNew() {
    setForm(EMPTY);
    setEditing("new");
    setError("");
  }
  function startEdit(v: OffsiteVendor) {
    setForm(toForm(v));
    setEditing(v.id);
    setError("");
  }

  async function save() {
    setIsSaving(true);
    setError("");
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew
          ? `/api/events/${eventId}/offsite-vendors`
          : `/api/events/${eventId}/offsite-vendors/${editing}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, channel: form.channel || null }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "保存に失敗しました");
        return;
      }
      onChange(
        isNew
          ? [...vendors, data.vendor]
          : vendors.map((v) => (v.id === data.vendor.id ? data.vendor : v))
      );
      setEditing(null);
    } catch {
      setError("保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  }

  async function quickStatus(v: OffsiteVendor, status: OffsiteStatus) {
    const res = await fetch(`/api/events/${eventId}/offsite-vendors/${v.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      onChange(vendors.map((x) => (x.id === v.id ? data.vendor : x)));
    }
  }

  async function remove(v: OffsiteVendor) {
    if (!window.confirm(`「${v.name}」を一覧から消しますか？`)) return;
    const res = await fetch(`/api/events/${eventId}/offsite-vendors/${v.id}`, {
      method: "DELETE",
    });
    if (res.ok) onChange(vendors.filter((x) => x.id !== v.id));
  }

  const formView = (
    <Card className="rounded-2xl border border-orange-200 shadow-sm">
      <CardContent className="p-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="ov-name">店名＊</Label>
            <Input id="ov-name" value={form.name} maxLength={100}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-category">業種</Label>
            <Input id="ov-category" value={form.category} maxLength={50} placeholder="例: キッチンカー（クレープ）"
              onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>連絡手段</Label>
            <Select value={form.channel || "none"}
              onValueChange={(v) => setForm({ ...form, channel: v === "none" ? "" : (v as OffsiteChannel) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">未設定</SelectItem>
                {OFFSITE_CHANNELS.map((c) => (
                  <SelectItem key={c} value={c}>{OFFSITE_CHANNEL_LABEL[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-contact">連絡先</Label>
            <Input id="ov-contact" value={form.contact} maxLength={200} placeholder="例: @kitchen_xxx"
              onChange={(e) => setForm({ ...form, contact: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>状態</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as OffsiteStatus })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {OFFSITE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{OFFSITE_STATUS_LABEL[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ov-note">メモ</Label>
          <Textarea id="ov-note" rows={3} value={form.note} maxLength={2000}
            placeholder="例: 12/20 DMで出店料を伝えた。返事待ち"
            onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setEditing(null)}>
            やめる
          </Button>
          <Button size="sm" className="rounded-full" onClick={save} disabled={isSaving || !form.name.trim()}>
            {isSaving && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
            保存
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-gray-900">てんむすびの外で集めた出店者</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            LINE・Instagram・電話などで声をかけた店も、ここで一緒に管理できます。出店者には見えません。
          </p>
        </div>
        {canEdit && editing === null && (
          <Button size="sm" variant="outline" className="rounded-full" onClick={startNew}>
            <Plus className="mr-1 h-4 w-4" />
            追加
          </Button>
        )}
      </div>

      {editing === "new" && formView}

      {vendors.length === 0 && editing !== "new" ? (
        <p className="rounded-2xl bg-white px-5 py-6 text-center text-sm text-gray-500 shadow-sm">
          まだ登録がありません
        </p>
      ) : (
        <ul className="space-y-3">
          {vendors.map((v) =>
            editing === v.id ? (
              <li key={v.id}>{formView}</li>
            ) : (
              <li key={v.id}>
                <Card className="rounded-2xl border-0 shadow-sm">
                  <CardContent className="p-5 space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100">
                        <UserRound className="h-5 w-5 text-gray-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-gray-900">{v.name}</p>
                          <Badge className={STATUS_STYLE[v.status]}>{OFFSITE_STATUS_LABEL[v.status]}</Badge>
                          <Badge variant="outline" className="font-normal">てんむすび外</Badge>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {[
                            v.category,
                            v.channel ? OFFSITE_CHANNEL_LABEL[v.channel] : null,
                            v.contact,
                          ]
                            .filter(Boolean)
                            .join(" ・ ") || "詳細未入力"}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(v)} aria-label="編集">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(v)} aria-label="削除">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                    {v.note && (
                      <p className="rounded-xl bg-gray-50 px-4 py-2 text-sm text-gray-700 whitespace-pre-wrap">
                        {v.note}
                      </p>
                    )}
                    {canEdit && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {OFFSITE_STATUSES.filter((s) => s !== v.status).map((s) => (
                          <Button key={s} variant="ghost" size="sm" className="h-7 rounded-full text-xs"
                            onClick={() => quickStatus(v, s)}>
                            → {OFFSITE_STATUS_LABEL[s]}
                          </Button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            )
          )}
        </ul>
      )}
    </section>
  );
}
