"use client";

import { useState } from "react";
import { Loader2, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * 主催者だけが見るメモ。「どこまで話したか」「次に何を伝えるか」を店ごとに残す
 * （2026-12-11 MTG）。出店者には見えない。
 */
export function OrganizerNoteEditor({
  applicationId,
  initialNote,
  onSaved,
  compact = false,
}: {
  applicationId: string;
  initialNote: string | null;
  onSaved?: (note: string | null) => void;
  compact?: boolean;
}) {
  const [note, setNote] = useState(initialNote ?? "");
  const [saved, setSaved] = useState(initialNote ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const dirty = note.trim() !== saved.trim();

  async function save() {
    setIsSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/applications/${applicationId}/note`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "保存に失敗しました");
        return;
      }
      setSaved(data.note ?? "");
      setNote(data.note ?? "");
      onSaved?.(data.note ?? null);
    } catch {
      setError("保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1 text-xs font-medium text-gray-700">
        <NotebookPen className="h-3.5 w-3.5" />
        メモ（主催者だけに見えます）
      </p>
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={compact ? 2 : 3}
        maxLength={2000}
        placeholder="例: 12/20 電源の要否を確認済み。搬入時間はまだ伝えていない"
        className="text-sm"
      />
      <div className="flex items-center justify-end gap-3">
        {error && <span className="text-xs text-red-600">{error}</span>}
        <Button size="sm" variant="outline" className="rounded-full" onClick={save} disabled={!dirty || isSaving}>
          {isSaving && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
          メモを保存
        </Button>
      </div>
    </div>
  );
}
