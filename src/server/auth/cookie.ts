import type { NextResponse } from "next/server";

import { getEnv } from "@/server/env";

import { FLOW_TTL_SECONDS, SESSION_TTL_SECONDS } from "./token";

export const SESSION_COOKIE = "lemmayard_session";

function baseOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: getEnv().NODE_ENV === "production",
    path: "/",
  };
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    ...baseOptions(),
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", { ...baseOptions(), maxAge: 0 });
}

/** Google sign-in flow state (AC-GSI-2): sent only to the Google routes, 10 minutes, single use. */
export const GOOGLE_FLOW_COOKIE = "lemmayard_google_flow";
const GOOGLE_FLOW_PATH = "/api/auth/google";

export function setGoogleFlowCookie(response: NextResponse, token: string): void {
  response.cookies.set(GOOGLE_FLOW_COOKIE, token, {
    ...baseOptions(),
    path: GOOGLE_FLOW_PATH,
    maxAge: FLOW_TTL_SECONDS,
  });
}

export function clearGoogleFlowCookie(response: NextResponse): void {
  response.cookies.set(GOOGLE_FLOW_COOKIE, "", { ...baseOptions(), path: GOOGLE_FLOW_PATH, maxAge: 0 });
}
