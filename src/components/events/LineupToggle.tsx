"use client";

import { useState } from "react";
import { Switch } from "@/components/ui/switch";

/**
 * 出店予定のお店としてイベントのページ・店のページに載せるか（出店者が決める。既定は載せる）。
 * 載せると、店をお気に入りに入れている人にも出店が知らされる（src/lib/eventLineup.ts）。
 */
export function LineupToggle({
  applicationId,
  initialHidden,
}: {
  applicationId: string;
  initialHidden: boolean;
}) {
  const [hidden, setHidden] = useState(initialHidden);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function change(show: boolean) {
    setIsSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/applications/${applicationId}/lineup`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden: !show }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "更新に失敗しました");
        return;
      }
      setHidden(data.hidden);
    } catch {
      setError("更新に失敗しました");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl bg-white/70 p-3">
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm text-gray-800">出店予定のお店として、イベントのページと店のページに載せる</span>
        <Switch checked={!hidden} onCheckedChange={change} disabled={isSaving} />
      </label>
      <p className="mt-1 text-xs text-gray-500">
        載せると、店をお気に入りに入れている人にも出店をお知らせします。
      </p>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
