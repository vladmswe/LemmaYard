import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LemmaOfTheDayPanel } from "@/components/auth-aside";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";
import { GoogleSignInBlock } from "@/components/google-sign-in";
import { googleErrorMessage } from "@/lib/auth/google";
import { DEFAULT_REDIRECT, safeRedirectPath } from "@/lib/safe-redirect";
import { isGoogleSignInEnabled } from "@/server/auth/google/oidc";
import { getCurrentUser } from "@/server/auth/session";
import { getLemmaOfTheDay } from "@/server/landing";

export const metadata: Metadata = { title: "Log in · LemmaYard", description: "Log in to LemmaYard to keep practicing." };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next: rawNext, error } = await searchParams;
  const next = safeRedirectPath(Array.isArray(rawNext) ? rawNext[0] : rawNext);
  if (await getCurrentUser()) redirect(next);

  const registerHref =
    next === DEFAULT_REDIRECT ? "/register" : `/register?next=${encodeURIComponent(next)}`;

  const lemma = await getLemmaOfTheDay();

  return (
    <AuthCard
      title="Welcome back"
      aside={<LemmaOfTheDayPanel lemma={lemma} />}
      description="Log in to keep practicing."
      footer={
        <p>
          New here?{" "}
          <Link href={registerHref} className="relative font-semibold text-link underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline">
            Sign up
          </Link>
        </p>
      }
    >
      {isGoogleSignInEnabled() && (
        <GoogleSignInBlock
          next={next === DEFAULT_REDIRECT ? null : next}
          error={googleErrorMessage(error)}
        />
      )}
      <AuthForm mode="login" next={next} />
    </AuthCard>
  );
}
