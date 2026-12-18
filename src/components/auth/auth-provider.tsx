import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import {
  canClaimDailyBonus,
  classifySpendCoinError,
  getInitials,
  getKolkataDateString,
  parseClaimDailyBonusResult,
  resolveAvatarUrl,
  resolveDisplayName,
  type ProfileRow,
  type SpendCoinErrorCode,
  type WalletRow,
} from "@/lib/auth/account";

export type ActionResult = { ok: true } | { ok: false; error: string };
export type SignUpResult =
  | { ok: true; needsEmailConfirmation: boolean }
  | { ok: false; error: string };
export type OAuthSignInResult =
  | { ok: true; redirected: boolean }
  | { ok: false; error: string };
export type ClaimBonusResult =
  | { ok: true; claimed: boolean; coins: number }
  | { ok: false; error: string };
export type SpendCoinResult =
  | { ok: true; remaining: number }
  | { ok: false; code: SpendCoinErrorCode; error: string };

type AuthContextValue = {
  loading: boolean;
  accountLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  wallet: WalletRow | null;
  displayName: string;
  avatarUrl: string | null;
  initials: string;
  coins: number;
  dailyBonusAvailable: boolean;
  passwordRecovery: boolean;
  refreshAccount: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<ActionResult>;
  signUpWithPassword: (name: string, email: string, password: string) => Promise<SignUpResult>;
  signInWithGoogle: () => Promise<OAuthSignInResult>;
  signInWithGitHub: () => Promise<OAuthSignInResult>;
  sendPasswordReset: (email: string) => Promise<ActionResult>;
  updatePassword: (password: string) => Promise<ActionResult>;
  updateProfile: (patch: {
    displayName?: string;
    avatarPath?: string | null;
  }) => Promise<ActionResult>;
  claimDailyBonus: () => Promise<ClaimBonusResult>;
  spendCoin: () => Promise<SpendCoinResult>;
  signOut: () => Promise<ActionResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchAccountRows(
  userId: string,
): Promise<{ profile: ProfileRow | null; wallet: WalletRow | null }> {
  const [profileRes, walletRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    profile: profileRes.error ? null : profileRes.data,
    wallet: walletRes.error ? null : walletRes.data,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [accountLoading, setAccountLoading] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [wallet, setWallet] = useState<WalletRow | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  const user = session?.user ?? null;

  useEffect(() => {
    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        if (!data.session) setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecovery(true);
      } else if (event === "SIGNED_OUT") {
        setPasswordRecovery(false);
        setProfile(null);
        setWallet(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (userId === null) {
      setProfile(null);
      setWallet(null);
      setAccountLoading(false);
      return;
    }

    let active = true;
    setAccountLoading(true);
    void fetchAccountRows(userId)
      .then((rows) => {
        if (!active) return;
        setProfile(rows.profile);
        setWallet(rows.wallet);
      })
      .finally(() => {
        if (!active) return;
        setAccountLoading(false);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const refreshAccount = useCallback(async () => {
    if (userId === null) return;
    setAccountLoading(true);
    try {
      const rows = await fetchAccountRows(userId);
      setProfile(rows.profile);
      setWallet(rows.wallet);
    } finally {
      setAccountLoading(false);
    }
  }, [userId]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    },
    [],
  );

  const signUpWithPassword = useCallback(
    async (name: string, email: string, password: string): Promise<SignUpResult> => {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: name.trim() },
          ...(redirectTo !== undefined ? { emailRedirectTo: redirectTo } : {}),
        },
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, needsEmailConfirmation: data.session === null };
    },
    [],
  );

  const signInWithGoogle = useCallback(async (): Promise<OAuthSignInResult> => {
    const redirectUri =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const result = await lovable.auth.signInWithOAuth(
      "google",
      redirectUri !== undefined ? { redirect_uri: redirectUri } : undefined,
    );
    if (result.error) {
      return { ok: false, error: result.error.message };
    }
    return { ok: true, redirected: Boolean(result.redirected) };
  }, []);

  const signInWithGitHub = useCallback(async (): Promise<OAuthSignInResult> => {
    const redirectTo =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      ...(redirectTo !== undefined ? { options: { redirectTo } } : {}),
    });
    if (error) {
      const msg = error.message.toLowerCase().includes("not enabled")
        ? "GitHub sign-in is not enabled on this Lovable Cloud backend yet. Use Google or email."
        : error.message;
      return { ok: false, error: msg };
    }
    return { ok: true, redirected: Boolean(data.url) };
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<ActionResult> => {
    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      redirectTo !== undefined ? { redirectTo } : undefined,
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<ActionResult> => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: error.message };
    setPasswordRecovery(false);
    return { ok: true };
  }, []);

  const updateProfile = useCallback(
    async (patch: { displayName?: string; avatarPath?: string | null }): Promise<ActionResult> => {
      if (userId === null) return { ok: false, error: "Sign in to update your profile." };
      const payload: { display_name?: string; avatar_path?: string | null; updated_at: string } = {
        updated_at: new Date().toISOString(),
      };
      if (patch.displayName !== undefined) payload.display_name = patch.displayName;
      if (patch.avatarPath !== undefined) payload.avatar_path = patch.avatarPath;

      const { data, error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", userId)
        .select("*")
        .single();

      if (error) return { ok: false, error: error.message };
      setProfile(data);
      return { ok: true };
    },
    [userId],
  );

  const claimDailyBonus = useCallback(async (): Promise<ClaimBonusResult> => {
    if (userId === null) return { ok: false, error: "Sign in to claim your daily bonus." };
    const { data, error } = await supabase.rpc("claim_daily_bonus");
    if (error) return { ok: false, error: error.message };

    const parsed = parseClaimDailyBonusResult(data);
    if (parsed === null) {
      await refreshAccount();
      return { ok: false, error: "Unexpected response while claiming daily bonus." };
    }

    const today = getKolkataDateString();
    setWallet((current) =>
      current !== null
        ? { ...current, coins: parsed.coins, last_daily_claim: today }
        : {
            user_id: userId,
            coins: parsed.coins,
            last_daily_claim: today,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
    );
    return { ok: true, claimed: parsed.claimed, coins: parsed.coins };
  }, [userId, refreshAccount]);

  const spendCoin = useCallback(async (): Promise<SpendCoinResult> => {
    if (userId === null) {
      return {
        ok: false,
        code: "not_signed_in",
        error: "Sign in to run a lookup. New accounts start with 25 free coins.",
      };
    }

    const { data, error } = await supabase.rpc("spend_coin");
    if (error) {
      const classified = classifySpendCoinError(error);
      if (classified.code === "insufficient_coins") {
        void refreshAccount();
      }
      return { ok: false, code: classified.code, error: classified.message };
    }

    if (typeof data !== "number" || !Number.isFinite(data)) {
      await refreshAccount();
      return { ok: false, code: "unknown", error: "Could not verify updated coin balance." };
    }

    setWallet((current) =>
      current !== null ? { ...current, coins: data, updated_at: new Date().toISOString() } : null,
    );
    return { ok: true, remaining: data };
  }, [userId, refreshAccount]);

  const signOut = useCallback(async (): Promise<ActionResult> => {
    const { error } = await supabase.auth.signOut();
    if (error) return { ok: false, error: error.message };
    setSession(null);
    setProfile(null);
    setWallet(null);
    setPasswordRecovery(false);
    return { ok: true };
  }, []);

  const displayName = resolveDisplayName(profile?.display_name, user);
  const avatarUrl = resolveAvatarUrl(profile?.avatar_path, user?.user_metadata);
  const initials = getInitials(displayName, user?.email);
  const coins = wallet?.coins ?? 0;
  const dailyBonusAvailable =
    user !== null && canClaimDailyBonus(wallet?.last_daily_claim ?? null);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      accountLoading,
      session,
      user,
      profile,
      wallet,
      displayName,
      avatarUrl,
      initials,
      coins,
      dailyBonusAvailable,
      passwordRecovery,
      refreshAccount,
      signInWithPassword,
      signUpWithPassword,
      signInWithGoogle,
      signInWithGitHub,
      sendPasswordReset,
      updatePassword,
      updateProfile,
      claimDailyBonus,
      spendCoin,
      signOut,
    }),
    [
      loading,
      accountLoading,
      session,
      user,
      profile,
      wallet,
      displayName,
      avatarUrl,
      initials,
      coins,
      dailyBonusAvailable,
      passwordRecovery,
      refreshAccount,
      signInWithPassword,
      signUpWithPassword,
      signInWithGoogle,
      signInWithGitHub,
      sendPasswordReset,
      updatePassword,
      updateProfile,
      claimDailyBonus,
      spendCoin,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (value === null) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
