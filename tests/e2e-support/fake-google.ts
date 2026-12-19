// Fake Google OpenID issuer for the e2e suite (docs/specs/google-sign-in.md,
// AC-GSI-13). Started by the harness on 127.0.0.1 (random port); the web
// server gets GOOGLE_OIDC_BASE_URL pointing at it. It plays Google's part
// faithfully enough to exercise the real flow:
//   GET  /authorize  checks client id, redirect URI and S256, then shows an
//                    account form (the spec fills in sub and email)
//   POST /approve    issues a one-time code and redirects to the callback
//   POST /token      checks code, client secret, redirect URI and the PKCE
//                    verifier, returns an RS256 ID token with the nonce
//   GET  /jwks       the public key set
import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { createFakeIssuer, FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, type FakeIssuer } from "../helpers/fake-google";

export { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET };

type Pending = {
  challenge: string;
  nonce: string;
  redirectUri: string;
  sub: string;
  email: string;
  emailVerified: boolean;
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function readForm(req: IncomingMessage): Promise<URLSearchParams> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

function send(res: ServerResponse, status: number, body: string, type = "text/plain") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

export async function startFakeGoogle(expectedRedirectUri: string): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const codes = new Map<string, Pending>();
  // The issuer's URL contains the port, so the key pair is made after listen().
  const ref: { issuer?: FakeIssuer } = {};

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://fake");
      if (req.method === "GET" && url.pathname === "/jwks") {
        return send(res, 200, JSON.stringify(ref.issuer!.jwks), "application/json");
      }
      if (req.method === "GET" && url.pathname === "/authorize") {
        const p = url.searchParams;
        const problems = [
          p.get("response_type") !== "code" && "response_type",
          p.get("client_id") !== FAKE_CLIENT_ID && "client_id",
          p.get("redirect_uri") !== expectedRedirectUri && "redirect_uri",
          p.get("code_challenge_method") !== "S256" && "code_challenge_method",
          !p.get("code_challenge") && "code_challenge",
          !p.get("state") && "state",
          !p.get("nonce") && "nonce",
          p.get("scope") !== "openid email profile" && "scope",
        ].filter(Boolean);
        if (problems.length > 0) return send(res, 400, `invalid authorization request: ${problems.join(", ")}`);
        const hidden = ["state", "nonce", "code_challenge", "redirect_uri"]
          .map((k) => `<input type="hidden" name="${k}" value="${escapeHtml(p.get(k)!)}">`)
          .join("");
        return send(
          res,
          200,
          `<!doctype html><html lang="en"><head><title>Fake Google</title></head><body>
<main><h1>Fake Google: choose an account</h1>
<form method="post" action="/approve">${hidden}
<label>Subject <input name="sub" value="1000"></label>
<label>Email <input name="email" value="someone@example.test"></label>
<label><input type="checkbox" name="email_verified" value="true" checked> Email verified</label>
<button type="submit" name="decision" value="allow">Allow</button>
<button type="submit" name="decision" value="deny">Cancel</button>
</form></main></body></html>`,
          "text/html; charset=utf-8",
        );
      }
      if (req.method === "POST" && url.pathname === "/approve") {
        const f = await readForm(req);
        const redirect = new URL(f.get("redirect_uri") ?? "");
        if (redirect.toString() !== expectedRedirectUri) return send(res, 400, "bad redirect_uri");
        redirect.searchParams.set("state", f.get("state") ?? "");
        if (f.get("decision") === "deny") {
          redirect.searchParams.set("error", "access_denied");
        } else {
          const code = randomBytes(16).toString("base64url");
          codes.set(code, {
            challenge: f.get("code_challenge") ?? "",
            nonce: f.get("nonce") ?? "",
            redirectUri: f.get("redirect_uri") ?? "",
            sub: f.get("sub") ?? "",
            email: f.get("email") ?? "",
            emailVerified: f.get("email_verified") === "true",
          });
          redirect.searchParams.set("code", code);
        }
        res.writeHead(302, { Location: redirect.toString() });
        return res.end();
      }
      if (req.method === "POST" && url.pathname === "/token") {
        const f = await readForm(req);
        const code = f.get("code") ?? "";
        const pending = codes.get(code);
        codes.delete(code); // one-time codes, like Google's
        const verifier = f.get("code_verifier") ?? "";
        const valid =
          pending &&
          f.get("grant_type") === "authorization_code" &&
          f.get("client_id") === FAKE_CLIENT_ID &&
          f.get("client_secret") === FAKE_CLIENT_SECRET &&
          f.get("redirect_uri") === pending.redirectUri &&
          createHash("sha256").update(verifier).digest("base64url") === pending.challenge;
        if (!valid) return send(res, 400, JSON.stringify({ error: "invalid_grant" }), "application/json");
        const idToken = await ref.issuer!.sign({
          sub: pending.sub,
          email: pending.email,
          email_verified: pending.emailVerified,
          nonce: pending.nonce,
        });
        return send(
          res,
          200,
          JSON.stringify({ id_token: idToken, access_token: "ya29.fake", token_type: "Bearer", expires_in: 3599 }),
          "application/json",
        );
      }
      return send(res, 404, "not found");
    } catch {
      return send(res, 500, "fake google error");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ref.issuer = await createFakeIssuer(baseUrl);
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
