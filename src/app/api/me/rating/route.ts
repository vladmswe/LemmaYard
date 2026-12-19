import { withDbErrors } from "@/server/http/request";
import { getMyRating, updateMyRating } from "@/server/rooms/self-rating";

export const dynamic = "force-dynamic";

/** Self: `{leetcodeRating, rooms: [{roomId, roomName, rating, ratedPairs, ratedSessions, provisional, source}]}`. */
export async function GET() {
  return withDbErrors("rooms.my_rating_failed", () => getMyRating());
}

/** Self: `{leetcodeRating: number | null}` → 200 (same shape + `reseeded`, `kept`). */
export async function POST(request: Request) {
  return withDbErrors("rooms.my_rating_update_failed", () => updateMyRating(request));
}
