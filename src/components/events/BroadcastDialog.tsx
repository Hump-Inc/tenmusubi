"use client";

import { useState } from "react";
import { Loader2, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * 出店者への一斉連絡（搬入時間・配置・持ち物など）。LINE グループの代わりに、
 * 応募ごとのやり取りへ同じ文を載せ、通知とメールでも届ける（2026-12-11 MTG）。
 */
export function BroadcastDialog({
  eventId,
  confirmedCount,
  activeCount,
  onSent,
}: {
  eventId: string;
  confirmedCount: number;
  activeCount: number;
  onSent?: (sent: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<"confirmed" | "active">("confirmed");
  const [body, setBody] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const count = target === "confirmed" ? confirmedCount : activeCount;

  async function send() {
    setIsSending(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${eventId}/broadcast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "送信に失敗しました");
        return;
      }
      setBody("");
      setOpen(false);
      onSent?.(data.sent);
    } catch {
      setError("送信に失敗しました");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="rounded-full" disabled={activeCount === 0}>
          <Megaphone className="mr-1 h-4 w-4" />
          一斉連絡
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>出店者へ一斉に連絡する</DialogTitle>
          <DialogDescription>
            それぞれのやり取りに同じ文が載り、通知とメールでも届きます。
            てんむすびの外で集めた出店者には届かないので、別にお伝えください。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <RadioGroup value={target} onValueChange={(v) => setTarget(v as "confirmed" | "active")}>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="confirmed" id="bc-confirmed" />
              <Label htmlFor="bc-confirmed" className="font-normal">
                出店決定の店だけ（{confirmedCount}店）
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="active" id="bc-active" />
              <Label htmlFor="bc-active" className="font-normal">
                やり取り中の店も含める（{activeCount}店）
              </Label>
            </div>
          </RadioGroup>
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={7}
            maxLength={2000}
            placeholder={"例: 当日の搬入は 8:00〜9:30 です。会場北側の入口からお入りください。\n出店場所は当日受付でお渡しします。"}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            onClick={send}
            disabled={isSending || !body.trim() || count === 0}
            className="rounded-full"
          >
            {isSending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            {count}店に送る
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
