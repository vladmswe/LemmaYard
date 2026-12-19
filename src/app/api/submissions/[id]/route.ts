import { getSubmission } from "@/server/submissions/get";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the judge drain runs in after() (src/server/judge-runner.ts)

/** The submission DTO for its owner; 404 otherwise; `Cache-Control: no-store`. */
export async function GET(_request: Request, ctx: RouteContext<"/api/submissions/[id]">) {
  const { id } = await ctx.params;
  return getSubmission(id);
}
