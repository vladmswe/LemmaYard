# Sign in with Google

Status: built (branch `feature/google-sign-in`). Owner set-up: `docs/DEPLOY.md`
section 3a.

## Goal

Visitors can create an account or log in with their Google account in two
clicks, next to the existing email + password form. LemmaYard keeps its own
session (the `lemmayard_session` JWT cookie); Google only proves who the person
is. Implemented directly against Google's OpenID Connect endpoints (authorization
code flow with PKCE), not through Supabase Auth or another auth library.

Non-goals: other providers, Supabase Auth, email verification for password
accounts, unlinking or account deletion UI, setting a password on a Google-only
account.

## Flow

```
Browser                       LemmaYard                                  Google
  | GET /api/auth/google/start?next=/rooms                                  |
  |----------------------------->| state, nonce, PKCE verifier -> signed     |
  |                              | flow cookie (10 min, httpOnly, Lax)       |
  |<-- 303 accounts.google.com/o/oauth2/v2/auth?...code_challenge=S256 ---- |
  |------------------------------------------------------------------------>|
  |<-- 302 /api/auth/google/callback?code&state ----------------------------|
  |----------------------------->| check state, clear flow cookie            |
  |                              | POST token endpoint (code + verifier) --->|
  |                              | verify ID token (JWKS, iss, aud, exp,     |
  |                              | nonce, email_verified)                    |
  |                              | account rules a-d (below)                 |
  |<-- 303 next + session cookie |                                           |
```

## Account rules

LemmaYard does not verify emails at password registration. Linking a Google
identity to an existing account only because the email matches would let
someone register `victim@gmail.com` with a password first and later share the
victim's account (pre-account hijacking). So:

- a) The identity (provider `google`, subject `sub`) is already linked: log in
  as its user.
- b) The flow was started by a signed-in user (the start route records the
  user id in the flow cookie, and the same user is still signed in at the
  callback): link the identity to that user. If the Google account is already
  linked to another user, refuse with a clear message. Return to `next` (the
  profile page by default) with a status message.
- c) Otherwise, if a user with the same email (case-insensitive) exists: do not
  link and do not log in. Redirect to `/login` with "An account with this email
  already exists. Log in with your password, then use Continue with Google to
  link it."
- d) Otherwise create a new user without a password and with a username derived
  from the email's local part, then link the identity and log in.

## Acceptance criteria

- **AC-GSI-1** With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` both set,
  `/login` and `/register` show a "Continue with Google" link (secondary button,
  Google "G" mark `aria-hidden`, divider "or") that keeps `?next=`. With either
  unset, no button renders and both Google routes answer 404. Setting only one
  of the two fails env validation.
- **AC-GSI-2** `GET /api/auth/google/start` redirects (303) to the authorization
  endpoint with `response_type=code`, `scope=openid email profile`, the client
  id, the exact redirect URI `<AUTH_URL origin>/api/auth/google/callback`, a
  random `state`, a random `nonce` and an S256 `code_challenge`. It sets the
  flow cookie `lemmayard_google_flow` (HS256 JWT signed with `AUTH_SECRET`,
  its own issuer and audience so it is never accepted as a session; httpOnly,
  SameSite=Lax, Secure in production, path `/api/auth/google`, 10 minutes)
  holding state, nonce, verifier, the sanitised `next` and, for a signed-in
  user, the link intent. "Continue with Google" is a plain link (GET), so the
  enforced CSP (`form-action 'self'`) stays unchanged.
- **AC-GSI-3** The callback accepts the flow only once: the flow cookie is
  cleared on every callback response; a missing, expired or forged cookie or a
  `state` mismatch redirects to `/login` with "Your Google sign-in expired or
  was interrupted. Try again." and makes no request to Google.
- **AC-GSI-4** The code is exchanged server-side (`client_secret_post`, with the
  PKCE verifier, 10 s timeout); the response is validated with Zod. The ID
  token is verified with `jose` against Google's JWKS (remote key set cached per
  instance): RS256 signature, `iss` ∈ {`accounts.google.com`,
  `https://accounts.google.com`}, `aud` = client id, `exp` and `iat` with 30 s
  clock tolerance, `nonce` equal to the flow's nonce, `email_verified === true`.
  Any failure redirects to `/login` with a friendly message, never a stack.
- **AC-GSI-5** Account rules a-d above. A Google sign-in for an email that
  belongs to an existing account without that identity never logs in and never
  links (rule c).
- **AC-GSI-6** New users (rule d) get a username derived from the email's local
  part: lowercased, characters outside `[a-z0-9_]` become `_`, repeated and
  edge underscores removed, at most 20 characters, padded to 3; a numeric
  suffix (`name2`, `name3`, …) on collision. User and identity are created in
  one transaction; a lost race (unique constraint on email, username or
  identity) is retried or resolved (email -> rule c, identity -> rule a).
- **AC-GSI-7** Password login for an account without a password fails with the
  same 401 "Invalid email or password." and the same argon2 work (dummy
  verify) as a wrong password, and counts as a failed login for the limits.
- **AC-GSI-8** Errors returned by Google (`error=access_denied` and others)
  redirect to `/login` with "Google sign-in was cancelled." or a generic
  "Google sign-in failed. Try again or use your password." Signed-in users who
  were linking get the status on the page they came from instead.
- **AC-GSI-9** Start and callback share a per-address limit (30 requests per
  15 minutes, same in-memory limiter as login; off with `AUTH_RATE_LIMITS=0`);
  over the limit the browser lands on `/login` with "Too many sign-in
  attempts. Try again in a few minutes."
- **AC-GSI-10** Logs never contain tokens, codes, emails, nonces, state values
  or the client secret: failures are logged as an event name plus a fixed
  reason (`google.token_exchange_failed` with the HTTP status, etc.).
- **AC-GSI-11** Data: one additive migration. `users.password_hash` becomes
  nullable; new table `user_identities` (`id`, `user_id` -> `users` ON DELETE
  CASCADE, `provider` CHECK in (`google`), `subject`, `email`, `created_at`),
  UNIQUE (`provider`, `subject`), index on `user_id`, RLS enabled with no
  policies. `docs/supabase/schema.sql` and `upgrade.sql` are regenerated.
- **AC-GSI-12** Signed-in users see a "Link Google account" action on their own
  profile page when Google sign-in is configured and their account has no
  Google identity yet; once linked the profile says "Google account linked".
- **AC-GSI-13** Test-only overrides: `GOOGLE_OIDC_BASE_URL` replaces Google's
  issuer, authorization, token and JWKS endpoints (`<base>`, `<base>/authorize`,
  `<base>/token`, `<base>/jwks`) for the e2e fake issuer. It is rejected by env
  validation in a deployed production build (Vercel, or `NODE_ENV=production`
  with a non-localhost `AUTH_URL`). Tests never call Google.
- **AC-GSI-14** UI quality: axe 0 serious/critical on `/login` and `/register`
  with the button; the CSP walk covers the pages and the whole Google round
  trip with zero violations; screenshots at 1440 and 390 px checked.

## Configuration

| Variable | Notes |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth client ID (Web application) from Google Cloud Console. Both or neither. |
| `GOOGLE_CLIENT_SECRET` | Its client secret. Server-only, never logged. |
| `GOOGLE_OIDC_BASE_URL` | Tests only: base URL of a fake issuer. Rejected in production. |

## Messages (`/login?error=<code>`)

| Code | Text |
| --- | --- |
| `google_cancelled` | Google sign-in was cancelled. |
| `google_failed` | Google sign-in failed. Try again or use your password. |
| `google_expired` | Your Google sign-in expired or was interrupted. Try again. |
| `google_unverified` | Your Google account's email address is not verified. |
| `google_email_exists` | An account with this email already exists. Log in with your password, then use Continue with Google to link it. |
| `google_rate_limited` | Too many sign-in attempts. Try again in a few minutes. |

Profile statuses (`?google=<code>`): `linked` "Google account linked. You can
now log in with Google.", `linked_elsewhere` "This Google account is already
linked to another LemmaYard account.", plus the error codes above.
