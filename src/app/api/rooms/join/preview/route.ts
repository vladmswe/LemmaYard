import { withDbErrors } from "@/server/http/request";
import { previewInvite } from "@/server/rooms/membership";

export const dynamic = "force-dynamic";

/** `{token}` → 200 `{name, memberCount, memberNames, shareSolutions, alreadyMember}`. */
export function POST(request: Request) {
  return withDbErrors("rooms.invite_preview_failed", () => previewInvite(request));
}
