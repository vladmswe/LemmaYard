// GET /api/auth/google/start?next=<path> (docs/specs/google-sign-in.md, AC-GSI-2):
// a plain link target, so the enforced CSP's form-action stays 'self'.
import type { NextRequest } from "next/server";

import { safeRedirectPath } from "@/lib/safe-redirect";
import { setGoogleFlowCookie } from "@/server/auth/cookie";
import { authorizationUrl, googleConfig, newFlowSecrets } from "@/server/auth/google/oidc";
import { loginWithError, redirectTo } from "@/server/auth/google/redirects";
import { googleRequestAllowed } from "@/server/auth/rate-limit";
import { getCurrentUser } from "@/server/auth/session";
import { signFlowToken } from "@/server/auth/token";
import { jsonError } from "@/server/http/request";
import { logError } from "@/server/log";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = googleConfig();
  if (!config) return jsonError(404, "Not found");

  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
  if (!googleRequestAllowed(request)) return loginWithError("google_rate_limited", next);

  // A signed-in user starts the flow to link Google to their account (rule b).
  let link: string | null;
  try {
    link = (await getCurrentUser())?.id ?? null;
  } catch (error) {
    logError("auth.google_start_failed", error);
    return loginWithError("google_failed", next);
  }

  const secrets = newFlowSecrets();
  const token = await signFlowToken({ ...secrets, next, link });
  const response = redirectTo(authorizationUrl(config, secrets));
  setGoogleFlowCookie(response, token);
  return response;
}
