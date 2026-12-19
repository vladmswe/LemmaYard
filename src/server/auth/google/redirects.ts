import { NextResponse } from "next/server";

import type { GoogleErrorCode, GoogleLinkStatus } from "@/lib/auth/google";
import { DEFAULT_REDIRECT, safeRedirectPath } from "@/lib/safe-redirect";
import { clearGoogleFlowCookie } from "@/server/auth/cookie";
import { getEnv } from "@/server/env";

/** 303 to a same-site path (resolved against AUTH_URL); never cached; the flow cookie is always cleared. */
export function redirectTo(path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, new URL(getEnv().AUTH_URL).origin), 303);
  response.headers.set("Cache-Control", "no-store");
  clearGoogleFlowCookie(response);
  return response;
}

/** `/login?error=<code>`, keeping a non-default `next`. */
export function loginWithError(code: GoogleErrorCode, next: string = DEFAULT_REDIRECT): NextResponse {
  const params = new URLSearchParams({ error: code });
  const safeNext = safeRedirectPath(next);
  if (safeNext !== DEFAULT_REDIRECT) params.set("next", safeNext);
  return redirectTo(`/login?${params.toString()}`);
}

/** `next` with `?google=<status>` added (the link flow of a signed-in user). */
export function withLinkStatus(next: string, status: GoogleLinkStatus): string {
  const base = "http://localhost";
  const url = new URL(safeRedirectPath(next), base);
  url.searchParams.set("google", status);
  return `${url.pathname}${url.search}${url.hash}`;
}
