import { createSubmission } from "@/server/submissions/create";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the judge drain runs in after() (src/server/judge-runner.ts)

/** `{language, code, customInput?}` → 202 `{id}` (PLAN.md section 6). */
export async function POST(request: Request, ctx: RouteContext<"/api/problems/[slug]/run">) {
  const { slug } = await ctx.params;
  return createSubmission(request, slug, "run");
}
