import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  Check,
  Gift,
  KeyRound,
  Lock,
  LogOut,
  Package,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import { Input } from "@/components/ui/input";
import {
  DAILY_BONUS_COINS,
  DISPLAY_NAME_MAX_LENGTH,
  LOOKUP_COIN_COST,
  PLANNED_COIN_PACKS,
  SIGNUP_BONUS_COINS,
  validateDisplayName,
  validatePassword,
} from "@/lib/auth/account";
import { prepareAvatarDataUrl } from "@/lib/auth/avatar";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile & Coins | N1LUX OSINT" },
      {
        name: "description",
        content: "Manage your N1LUX OSINT profile, photo, password, coin balance, and daily bonus.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const navigate = useNavigate();
  const {
    loading,
    user,
    profile,
    displayName,
    avatarUrl,
    initials,
    coins,
    dailyBonusAvailable,
    updateProfile,
    claimDailyBonus,
    updatePassword,
    signOut,
  } = useAuth();

  const [nameInput, setNameInput] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [claimingBonus, setClaimingBonus] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(displayName);
  }, [displayName]);

  const handleSaveName = async (event: FormEvent) => {
    event.preventDefault();
    if (savingName) return;
    const checked = validateDisplayName(nameInput);
    if (!checked.ok) {
      toast.error(checked.error);
      return;
    }
    setSavingName(true);
    try {
      const res = await updateProfile({ displayName: checked.value });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Profile name updated");
    } finally {
      setSavingName(false);
    }
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined || uploadingPhoto) return;

    setUploadingPhoto(true);
    try {
      const prepared = await prepareAvatarDataUrl(file);
      if (!prepared.ok) {
        toast.error(prepared.error);
        return;
      }
      const res = await updateProfile({ avatarPath: prepared.dataUrl });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Profile photo updated");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      const res = await updateProfile({ avatarPath: null });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Custom photo removed");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleClaimBonus = async () => {
    if (claimingBonus) return;
    setClaimingBonus(true);
    try {
      const res = await claimDailyBonus();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.claimed) {
        toast.success(`+${DAILY_BONUS_COINS} daily bonus coins added!`);
      } else {
        toast.info("Daily bonus already claimed today.");
      }
    } finally {
      setClaimingBonus(false);
    }
  };

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (savingPassword) return;
    setPasswordError(null);

    const check = validatePassword(newPassword);
    if (!check.ok) {
      setPasswordError(check.error);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await updatePassword(newPassword);
      if (!res.ok) {
        setPasswordError(res.error);
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password changed");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    const res = await signOut();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Signed out");
    void navigate({ to: "/" });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 pb-16 pt-14 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-2" aria-hidden>
          <div className="skeleton-shimmer h-72 rounded-[18px]" />
          <div className="skeleton-shimmer h-72 rounded-[18px]" />
        </div>
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="mx-auto max-w-md px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
        <div className="glass p-6 text-center sm:p-8">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <UserIcon className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Sign in to view your profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Get {SIGNUP_BONUS_COINS} free coins when you sign up, plus +{DAILY_BONUS_COINS} daily
            bonus coins every day.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button asChild className="rounded-xl bg-gradient-brand">
              <Link to="/login" search={{ redirect: "/profile" }}>
                Sign in
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl border-glass-border bg-glass">
              <Link to="/login" search={{ mode: "signup", redirect: "/profile" }}>
                Create account
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const providerRaw = user.app_metadata["provider"];
  const providerLabel = typeof providerRaw === "string" && providerRaw !== "" ? providerRaw : "email";
  const hasCustomAvatar = typeof profile?.avatar_path === "string" && profile.avatar_path !== "";

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Profile & Coins</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your name, photo, password, and single coin balance.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleSignOut}
          className="rounded-xl border-glass-border bg-glass"
        >
          <LogOut aria-hidden />
          Sign out
        </Button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="glass p-6" aria-labelledby="profile-card-heading">
          <h2 id="profile-card-heading" className="text-lg font-semibold">
            Profile
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Signed in via {providerLabel} · {user.email}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Avatar className="size-20 border border-glass-border">
              {avatarUrl !== null && <AvatarImage src={avatarUrl} alt={displayName} />}
              <AvatarFallback className="bg-primary/15 text-lg font-semibold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePhotoChange}
                className="sr-only"
                aria-label="Upload profile photo"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border-glass-border bg-glass"
              >
                <Camera aria-hidden />
                {uploadingPhoto ? "Saving photo..." : "Upload photo"}
              </Button>
              {hasCustomAvatar && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingPhoto}
                  onClick={handleRemovePhoto}
                  className="rounded-xl text-muted-foreground hover:text-destructive"
                >
                  <Trash2 aria-hidden />
                  Remove
                </Button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveName} className="mt-6 grid gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="profile-display-name" className="text-sm font-medium">
                Display name
              </label>
              <Input
                id="profile-display-name"
                type="text"
                maxLength={DISPLAY_NAME_MAX_LENGTH}
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder="Your name"
                className="h-11 rounded-xl bg-glass"
              />
            </div>
            <Button
              type="submit"
              disabled={savingName}
              className="h-10 justify-self-start rounded-xl bg-gradient-brand px-5"
            >
              {savingName ? "Saving..." : "Save name"}
            </Button>
          </form>
        </section>

        <section className="glass flex flex-col justify-between p-6" aria-labelledby="coins-card-heading">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="coins-card-heading" className="text-lg font-semibold">
                  Coin balance
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {LOOKUP_COIN_COST} coin per lookup · {SIGNUP_BONUS_COINS} sign-up bonus
                </p>
              </div>
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-warning/10">
                <CoinIcon className="w-8" />
              </span>
            </div>

            <div className="mt-5 rounded-2xl border border-glass-border bg-glass p-5">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Available balance</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">
                {coins} <span className="text-lg font-medium text-muted-foreground">Coins</span>
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-glass-border bg-glass p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Daily bonus (+{DAILY_BONUS_COINS} coins)</p>
                <p className="text-xs text-muted-foreground">
                  {dailyBonusAvailable
                    ? "Ready to claim for today."
                    : "Claimed today. Resets at midnight IST."}
                </p>
              </div>
              <Button
                type="button"
                disabled={!dailyBonusAvailable || claimingBonus}
                onClick={handleClaimBonus}
                className={
                  dailyBonusAvailable
                    ? "shrink-0 rounded-xl bg-gradient-brand"
                    : "shrink-0 rounded-xl"
                }
                variant={dailyBonusAvailable ? "default" : "secondary"}
              >
                {dailyBonusAvailable ? <Gift aria-hidden /> : <Check aria-hidden />}
                {claimingBonus
                  ? "Claiming..."
                  : dailyBonusAvailable
                    ? `Claim +${DAILY_BONUS_COINS}`
                    : "Claimed"}
              </Button>
            </div>
          </div>
        </section>

        <section className="glass p-6" aria-labelledby="security-card-heading">
          <div className="flex items-center gap-2.5">
            <KeyRound className="size-5 text-primary" aria-hidden />
            <h2 id="security-card-heading" className="text-lg font-semibold">
              Change password
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Update the password for your signed-in account.
          </p>

          <form onSubmit={handleChangePassword} noValidate className="mt-5 grid gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="profile-new-password" className="text-sm font-medium">
                New password
              </label>
              <Input
                id="profile-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="h-11 rounded-xl bg-glass"
              />
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="profile-confirm-password" className="text-sm font-medium">
                Confirm password
              </label>
              <Input
                id="profile-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Re-enter new password"
                className="h-11 rounded-xl bg-glass"
              />
            </div>

            {passwordError !== null && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {passwordError}
              </p>
            )}

            <Button
              type="submit"
              disabled={savingPassword}
              variant="secondary"
              className="mt-1 h-10 justify-self-start rounded-xl px-5"
            >
              {savingPassword ? "Updating..." : "Update password"}
            </Button>
          </form>
        </section>

        <section className="glass p-6" aria-labelledby="packs-card-heading">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Package className="size-5 text-primary" aria-hidden />
              <h2 id="packs-card-heading" className="text-lg font-semibold">
                Coin packs
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-glass-border bg-glass px-2.5 py-0.5 text-xs text-muted-foreground">
              <Lock className="size-3" aria-hidden />
              Coming next
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Pack purchases will go live once payment setup and pack prices are added.
          </p>

          <ul className="mt-5 grid gap-2.5">
            {PLANNED_COIN_PACKS.map((pack) => (
              <li
                key={pack.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-glass-border bg-glass px-4 py-3 opacity-85"
              >
                <div>
                  <p className="text-sm font-medium">{pack.name}</p>
                  <p className="text-xs text-muted-foreground">{pack.bonusLabel}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
                  <CoinIcon className="w-4 text-[10px]" animate={false} />
                  {pack.coins}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
