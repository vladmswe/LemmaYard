import { CircleAlertIcon } from "lucide-react";
import { cn } from "cn";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { googleStartHref } from "@/lib/auth/google";

/**
 * Google's "G" mark. Its four brand colours are required by Google's sign-in
 * branding guidelines, the one place raw hex is allowed outside tokens.
 */
export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={className} focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * "Continue with Google" (docs/specs/google-sign-in.md, AC-GSI-1): a plain
 * link (GET) to the start route, never a form POST, so the CSP's form-action
 * does not apply to the redirect to Google.
 */
export function GoogleButton({
  next,
  label = "Continue with Google",
  className,
}: {
  next: string | null;
  label?: string;
  className?: string;
}) {
  return (
    <a
      href={googleStartHref(next)}
      data-testid="google-sign-in"
      className={buttonVariants({ variant: "secondary", className: cn("w-full", className) })}
    >
      <GoogleMark className="size-[18px]!" />
      {label}
    </a>
  );
}

/** The Google button, then an "or" divider above the email form (login / register). */
export function GoogleSignInBlock({ next, error }: { next: string | null; error: string | null }) {
  return (
    <div className="mb-6 flex flex-col gap-6">
      {error && (
        <Alert variant="danger" role="alert" data-testid="google-error">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
      <GoogleButton next={next} />
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        or
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
