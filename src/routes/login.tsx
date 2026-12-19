import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { useAuth } from "@/components/auth/auth-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import {
  AuthDotBackdrop,
  ModernLoginSignup,
  type AuthMode,
} from "@/components/ui/modern-login-signup";
import {
  SIGNUP_BONUS_COINS,
  validateDisplayName,
  validatePassword,
} from "@/lib/auth/account";

const loginSearchSchema = z.object({
  mode: z.enum(["signin", "signup", "forgot"]).optional(),
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  head: () => ({
    meta: [
      { title: "Sign in | N1LUX OSINT" },
      {
        name: "description",
        content: "Sign in or create an N1LUX OSINT account to get 25 free coins and daily bonuses.",
      },
    ],
  }),
  component: LoginPage,
});

function sanitizeRedirect(raw: string | undefined): string {
  if (raw === undefined || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }
  return raw;
}

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const {
    loading,
    user,
    displayName,
    avatarUrl,
    initials,
    coins,
    signInWithPassword,
    signUpWithPassword,
    signInWithGoogle,
    signInWithGitHub,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(search.mode ?? "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<"google" | "github" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const targetRedirect = sanitizeRedirect(search.redirect);

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfo(null);
    void navigate({
      to: "/login",
      search: (prev: { mode?: "signin" | "signup" | "forgot" | undefined; redirect?: string | undefined }) => ({ ...prev, mode: nextMode }),
      replace: true,
    });
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setError(null);
    setInfo(null);
    setOauthBusy(provider);
    try {
      const result = provider === "google" ? await signInWithGoogle() : await signInWithGitHub();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!result.redirected) {
        toast.success(`Signed in with ${provider === "google" ? "Google" : "GitHub"}`);
        void navigate({ to: targetRedirect });
      }
    } finally {
      setOauthBusy(null);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    if (trimmedEmail === "" || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    if (mode === "forgot") {
      setSubmitting(true);
      try {
        const res = await sendPasswordReset(trimmedEmail);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setInfo(
          "Password reset link sent. Check your inbox and open the link to set a new password.",
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      setError(passwordCheck.error);
      return;
    }

    if (mode === "signup") {
      const nameCheck = validateDisplayName(name);
      if (!nameCheck.ok) {
        setError(nameCheck.error);
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }

      setSubmitting(true);
      try {
        const res = await signUpWithPassword(nameCheck.value, trimmedEmail, password);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        if (res.needsEmailConfirmation) {
          setInfo(
            "Account created! Please check your email and click the confirmation link to activate your 25 free coins.",
          );
          return;
        }
        toast.success(`Welcome! ${SIGNUP_BONUS_COINS} free coins added to your wallet.`);
        void navigate({ to: targetRedirect });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithPassword(trimmedEmail, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Signed in");
      void navigate({ to: targetRedirect });
    } finally {
      setSubmitting(false);
    }
  };

  if (!loading && user !== null) {
    return (
      <div className="relative flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:px-6">
        <AuthDotBackdrop />
        <div className="glass-strong relative z-10 w-full max-w-md p-6 sm:p-8">
          <div className="flex items-center gap-4">
            <Avatar className="size-14 border border-glass-border">
              {avatarUrl !== null && <AvatarImage src={avatarUrl} alt={displayName} />}
              <AvatarFallback className="bg-primary/15 font-semibold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted-foreground">Signed in</p>
              <h1 className="truncate text-xl font-semibold">{displayName}</h1>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-xl border border-glass-border bg-glass px-4 py-3">
            <span className="text-sm text-muted-foreground">Coin balance</span>
            <span className="inline-flex items-center gap-2 font-semibold text-foreground">
              <CoinIcon className="w-5 text-[11px]" />
              {coins} Coins
            </span>
          </div>

          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button asChild className="rounded-xl bg-gradient-brand">
              <Link to={targetRedirect}>
                Continue
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl border-glass-border bg-glass">
              <Link to="/profile">Profile & Coins</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ModernLoginSignup
      mode={mode}
      onModeChange={handleModeChange}
      name={name}
      onNameChange={setName}
      email={email}
      onEmailChange={setEmail}
      password={password}
      onPasswordChange={setPassword}
      confirmPassword={confirmPassword}
      onConfirmPasswordChange={setConfirmPassword}
      onSubmit={handleSubmit}
      onGoogle={() => {
        void handleOAuth("google");
      }}
      onGitHub={() => {
        void handleOAuth("github");
      }}
      submitting={submitting}
      oauthBusy={oauthBusy}
      error={error}
      info={info}
    />
  );
}


