import { SignIn } from "@clerk/react";

import syncspaceLogo from "../assets/syncspace_logo.png";
import { ModeToggle } from "./mode-toggle";

/**
 * Full-page Clerk sign-in with the animated background and theme toggle.
 * Style the Clerk card itself by passing `clerkAppearance` to `ClerkProvider`.
 *
 * Uses the combined sign-in-or-up flow (`withSignUp`) so email verification stays
 * embedded on the current host. Relative redirect URLs (default `/`) resolve
 * against `window.location.origin`, which keeps uusi/superadmin/dev/prod on the
 * host the user started from instead of the Clerk instance home URL.
 */
export function SignInScreen({
  fallbackRedirectUrl = "/",
  signUpFallbackRedirectUrl = fallbackRedirectUrl,
}: {
  fallbackRedirectUrl?: string;
  signUpFallbackRedirectUrl?: string;
}) {
  return (
    <main className="relative flex min-h-svh w-full items-center justify-center overflow-hidden p-6">
      <div
        className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-gradient-red/40 blur-3xl animate-float"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute top-1/3 -right-20 h-80 w-80 rounded-full bg-gradient-warm/35 blur-3xl animate-float-delayed"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-12 left-1/3 h-56 w-56 rounded-full bg-gradient-rose/30 blur-3xl animate-float-slow"
        aria-hidden
      />

      <div className="absolute top-4 right-4 z-20">
        <ModeToggle />
      </div>

      <div className="relative z-10 flex w-full max-w-[25rem] flex-col items-center gap-6">
        <div className="flex items-center gap-3">
          <img src={syncspaceLogo} alt="" className="size-12 shrink-0" />
          <span className="text-2xl font-semibold tracking-tight">Syncspace</span>
        </div>
        {/* Hash routing keeps Clerk's sub-steps (verify email, SSO callback) on this page. */}
        <SignIn
          routing="hash"
          withSignUp
          fallbackRedirectUrl={fallbackRedirectUrl}
          signUpFallbackRedirectUrl={signUpFallbackRedirectUrl}
        />
      </div>
    </main>
  );
}
