import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

import { getEnv } from "@/server/env";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const ALG = "HS256";
const ISSUER = "lemmayard";

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

/** Signs a session JWT (HS256, `AUTH_SECRET`) for the given user id. */
export function signSessionToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: ALG })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Returns the user id from a valid, unexpired token; null for anything else. */
export async function verifySessionToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: [ALG],
      issuer: ISSUER,
    });
    const sub = z.uuid().safeParse(payload.sub);
    return sub.success ? sub.data : null;
  } catch {
    return null;
  }
}

// Google sign-in flow state (docs/specs/google-sign-in.md, AC-GSI-2): same key,
// its own issuer and audience, so a flow token is never accepted as a session
// and a session token never as a flow.
export const FLOW_TTL_SECONDS = 10 * 60;
const FLOW_ISSUER = "lemmayard:google-flow";
const FLOW_AUDIENCE = "lemmayard:google-callback";

const flowSchema = z.object({
  state: z.string().min(16).max(128),
  nonce: z.string().min(16).max(128),
  verifier: z.string().min(43).max(128),
  next: z.string().min(1).max(2048),
  /** Set when a signed-in user started the flow to link Google to their account. */
  link: z.uuid().nullable(),
});

export type FlowState = z.infer<typeof flowSchema>;

export function signFlowToken(flow: FlowState): Promise<string> {
  return new SignJWT({ ...flow })
    .setProtectedHeader({ alg: ALG })
    .setIssuer(FLOW_ISSUER)
    .setAudience(FLOW_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${FLOW_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** The flow state from a valid, unexpired flow token; null for anything else. */
export async function verifyFlowToken(token: string): Promise<FlowState | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: [ALG],
      issuer: FLOW_ISSUER,
      audience: FLOW_AUDIENCE,
    });
    const flow = flowSchema.safeParse(payload);
    return flow.success ? flow.data : null;
  } catch {
    return null;
  }
}
