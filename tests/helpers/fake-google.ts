// A local stand-in for Google's OpenID issuer (docs/specs/google-sign-in.md,
// AC-GSI-13): an RS256 key pair generated per test run, its public JWKS and an
// ID-token signer. Used by the unit and integration tests and by the e2e fake
// issuer server (tests/e2e-support/fake-google.ts). Never touches the network.
import { randomUUID } from "node:crypto";

import { exportJWK, generateKeyPair, SignJWT, type JSONWebKeySet, type JWTPayload } from "jose";

export const FAKE_CLIENT_ID = "lemmayard-test.apps.googleusercontent.com";
export const FAKE_CLIENT_SECRET = "fake-client-secret-for-tests";

export type FakeIssuer = {
  issuer: string;
  jwks: JSONWebKeySet;
  /** Signs an ID token; `claims` override the defaults, `null` removes a claim. */
  sign(claims?: Record<string, unknown>, options?: { expiresInSec?: number; iatOffsetSec?: number }): Promise<string>;
};

export async function createFakeIssuer(issuer: string, clientId = FAKE_CLIENT_ID): Promise<FakeIssuer> {
  const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
  const kid = randomUUID();
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };

  return {
    issuer,
    jwks: { keys: [jwk] },
    async sign(claims = {}, options = {}) {
      const now = Math.floor(Date.now() / 1000) + (options.iatOffsetSec ?? 0);
      const payload: Record<string, unknown> = {
        iss: issuer,
        aud: clientId,
        sub: "100000000000000000001",
        email: "ada@example.test",
        email_verified: true,
        iat: now,
        exp: now + (options.expiresInSec ?? 3600),
        ...claims,
      };
      for (const [key, value] of Object.entries(payload)) if (value === null) delete payload[key];
      return new SignJWT(payload as JWTPayload).setProtectedHeader({ alg: "RS256", kid }).sign(privateKey);
    },
  };
}
