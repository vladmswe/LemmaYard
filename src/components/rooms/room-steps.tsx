// "How rooms work" in three steps (docs/specs/rooms-v2.md §21): the /rooms
// empty state, the signed-out /rooms page and the landing section share it,
// so the copy stays one source. Server component, no state.
import { cn } from "cn";

export const ROOM_STEPS = [
  {
    title: "Create a team room",
    body: "Name it after your group. Only its members can see it, its sessions and its history.",
  },
  {
    title: "Share the invite link",
    body: "Send the link to your chat. Friends with a LemmaYard account join with one click.",
  },
  {
    title: "Start a timed session",
    body: "Pick 60, 90 or 120 minutes and a difficulty. Everyone gets the same random problems, and each solve shows up for the whole room within seconds.",
  },
] as const;

export function RoomSteps({ className, tone = "paper" }: { className?: string; tone?: "paper" | "card" }) {
  return (
    <ol className={cn("grid gap-3 sm:grid-cols-3 sm:gap-4", className)} data-testid="room-steps">
      {ROOM_STEPS.map((step, i) => (
        <li
          key={step.title}
          className={cn(
            "flex flex-col gap-2 rounded-xl border px-5 py-4",
            tone === "card" ? "bg-card shadow-sm" : "bg-background",
          )}
        >
          <span aria-hidden className="font-mono text-[0.8125rem] font-semibold text-primary tabular-nums">
            {String(i + 1).padStart(2, "0")}
          </span>
          <h3 className="text-[1.0625rem]/6 font-semibold">
            <span className="sr-only">Step {i + 1}: </span>
            {step.title}
          </h3>
          <p className="text-sm text-foreground-secondary">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}
