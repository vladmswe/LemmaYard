"use client";

// "Quick session" (docs/specs/rooms-v2.md §21): duration 60/90/120 and a
// difficulty, then the lobby opens with 4 random problems drawn. Friends join
// the lobby; the host presses Start. Two clicks with the defaults.
import { ZapIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { sessionHref } from "@/lib/rooms/live-view";
import {
  QUICK_DEFAULTS,
  QUICK_DURATIONS,
  QUICK_LEVELS,
  quickDurationLabel,
  quickLevelLabel,
  quickSessionBody,
  quickSessionSummary,
  type QuickDuration,
  type QuickLevel,
} from "@/lib/rooms/quick-session";

import { sessionApi } from "../live/session-api";

const DURATION_OPTIONS = QUICK_DURATIONS.map((d) => ({ value: String(d) as `${QuickDuration}`, label: quickDurationLabel(d) }));
const LEVEL_OPTIONS = QUICK_LEVELS.map((l) => ({ value: l, label: quickLevelLabel(l) }));

export function QuickSessionDialog({
  roomId,
  variant = "secondary",
}: {
  roomId: string;
  variant?: "default" | "secondary" | "night";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [duration, setDuration] = useState<QuickDuration>(QUICK_DEFAULTS.durationMin);
  const [level, setLevel] = useState<QuickLevel>(QUICK_DEFAULTS.level);

  async function create() {
    setPending(true);
    const res = await sessionApi.create(roomId, quickSessionBody(duration, level));
    if (res.ok) {
      router.push(sessionHref(roomId, res.data.id));
      return; // stay busy while navigating
    }
    setPending(false);
    if (res.code === "session_open" && res.sessionId) {
      toast.info("This room already has an open session");
      router.push(sessionHref(roomId, res.sessionId));
      return;
    }
    toast.error(res.error);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger render={<Button variant={variant} data-testid="quick-session" />}>
        <ZapIcon aria-hidden />
        Quick session
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quick session</DialogTitle>
          <DialogDescription>
            Pick how long and how hard. We draw 4 random problems, preferring ones nobody here has solved. Friends join
            the lobby, then you press Start and the timer runs for everyone.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span aria-hidden className="text-sm font-medium">
              Duration
            </span>
            <Segmented
              label="Duration"
              size="lg"
              options={DURATION_OPTIONS}
              value={String(duration) as `${QuickDuration}`}
              onValueChange={(v) => setDuration(Number(v) as QuickDuration)}
              className="self-start"
            />
          </div>
          <div className="flex flex-col gap-2">
            <span aria-hidden className="text-sm font-medium">
              Difficulty
            </span>
            <Segmented
              label="Difficulty"
              size="lg"
              options={LEVEL_OPTIONS}
              value={level}
              onValueChange={setLevel}
              className="self-start"
            />
          </div>
          <p className="text-sm text-foreground-secondary" data-testid="quick-session-summary">
            {quickSessionSummary(duration, level)}
          </p>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" disabled={pending} />}>Cancel</DialogClose>
          <Button loading={pending} onClick={create} data-testid="quick-session-open">
            Open the lobby
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
