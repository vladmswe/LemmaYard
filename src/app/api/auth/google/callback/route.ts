// GET /api/auth/google/callback?code&state (docs/specs/google-sign-in.md,
// AC-GSI-3..10): single-use flow cookie, server-side code exchange, ID token
// verification, account rules a-d. Every outcome is a 303 redirect with a
// fixed message code; logs carry event names and fixed reasons only.
import type { NextRequest } from "next/server";
import { z } from "zod";

import type { GoogleErrorCode } from "@/lib/auth/google";
import { GOOGLE_FLOW_COOKIE, setSessionCookie } from "@/server/auth/cookie";
import { resolveGoogleSignIn } from "@/server/auth/google/accounts";
import {
  exchangeCode,
  GoogleAuthError,
  googleConfig,
  remoteKeySet,
  verifyIdToken,
  type GoogleIdentity,
} from "@/server/auth/google/oidc";
import { loginWithError, redirectTo, withLinkStatus } from "@/server/auth/google/redirects";
import { googleRequestAllowed } from "@/server/auth/rate-limit";
import { getCurrentUser } from "@/server/auth/session";
import { signSessionToken, verifyFlowToken, type FlowState } from "@/server/auth/token";
import { jsonError } from "@/server/http/request";
import { logError } from "@/server/log";

export const dynamic = "force-dynamic";

const paramString = z.string().min(1).max(4096);

/** Where a failure goes: back to the page of a signed-in user who was linking, else /login. */
function fail(code: GoogleErrorCode, flow: FlowState | null) {
  if (flow?.link) return redirectTo(withLinkStatus(flow.next, code));
  return loginWithError(code, flow?.next);
}

export async function GET(request: NextRequest) {
  const config = googleConfig();
  if (!config) return jsonError(404, "Not found");
  if (!googleRequestAllowed(request)) return loginWithError("google_rate_limited");

  const params = request.nextUrl.searchParams;
  const flowToken = request.cookies.get(GOOGLE_FLOW_COOKIE)?.value;
  const stored = flowToken ? await verifyFlowToken(flowToken) : null;
  const state = paramString.safeParse(params.get("state"));
  // The flow is trusted only when the returned state matches the cookie's (CSRF).
  const flow = stored && state.success && state.data === stored.state ? stored : null;

  const providerError = params.get("error");
  if (providerError !== null) {
    return fail(providerError === "access_denied" ? "google_cancelled" : "google_failed", flow);
  }
  if (!flow) return fail("google_expired", null);

  const code = paramString.safeParse(params.get("code"));
  if (!code.success) return fail("google_failed", flow);

  let identity: GoogleIdentity;
  try {
    const idToken = await exchangeCode(config, code.data, flow.verifier);
    identity = await verifyIdToken(idToken, {
      keys: remoteKeySet(config.jwksUri),
      issuers: config.issuers,
      clientId: config.clientId,
      nonce: flow.nonce,
    });
  } catch (error) {
    // GoogleAuthError messages are fixed reasons (+ HTTP status), never values.
    const reason = error instanceof GoogleAuthError ? error.reason : "unexpected";
    logError("auth.google_verify_failed", error, { reason });
    return fail(reason === "email_unverified" ? "google_unverified" : "google_failed", flow);
  }

  try {
    // Rule b only while the user who started the link flow is still signed in.
    let linkUserId: string | null = null;
    if (flow.link) {
      const current = await getCurrentUser();
      if (current?.id !== flow.link) return fail("google_expired", { ...flow, link: null });
      linkUserId = current.id;
    }

    const outcome = await resolveGoogleSignIn(identity, linkUserId);
    switch (outcome.kind) {
      case "login":
      case "created": {
        const response = redirectTo(flow.next);
        setSessionCookie(response, await signSessionToken(outcome.userId));
        return response;
      }
      case "linked":
        return redirectTo(withLinkStatus(flow.next, "linked"));
      case "linked_elsewhere":
        return redirectTo(withLinkStatus(flow.next, "linked_elsewhere"));
      case "email_exists":
        return loginWithError("google_email_exists", flow.next);
    }
  } catch (error) {
    // Database failures: safeError drops Drizzle's SQL params (the email).
    logError("auth.google_account_failed", error);
    return fail("google_failed", flow);
  }
}
