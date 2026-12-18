import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthDotBackdrop } from "@/components/ui/modern-login-signup";
import { validatePassword } from "@/lib/auth/account";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password | N1LUX OSINT" },
      { name: "description", content: "Choose a new password for your N1LUX OSINT account." },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { loading, user, updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const check = validatePassword(password);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Password updated");
      void navigate({ to: "/profile" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
        <div className="skeleton-shimmer h-72 rounded-[18px]" aria-hidden />
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="relative flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:px-6">
        <AuthDotBackdrop />
        <div className="glass-strong relative z-10 w-full max-w-md p-6 text-center sm:p-8">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <KeyRound className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold">Reset link expired or missing</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Open the password reset link from your email, or request a new link below.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button asChild className="rounded-xl bg-gradient-brand">
              <Link to="/login" search={{ mode: "forgot" }}>
                Request reset link
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl border-glass-border bg-glass">
              <Link to="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:px-6">
      <AuthDotBackdrop />
      <div className="glass-strong relative z-10 w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-xl font-semibold">Set a new password</h1>
            <p className="text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="reset-password" className="text-sm font-medium">
              New password
            </label>
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="h-11 rounded-xl bg-glass pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="reset-confirm-password" className="text-sm font-medium">
              Confirm new password
            </label>
            <Input
              id="reset-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter password"
              className="h-11 rounded-xl bg-glass"
              required
            />
          </div>

          {error !== null && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          )}

          <Button type="submit" disabled={submitting} className="h-11 rounded-xl bg-gradient-brand">
            {submitting ? "Updating..." : "Update password"}
          </Button>
        </form>
      </div>
    </div>
  );
}
