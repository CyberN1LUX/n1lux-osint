import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  ChevronDown,
  Gift,
  Grid2x2,
  Home,
  Info,
  LogIn,
  LogOut,
  Menu,
  Search,
  User,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CoinIcon } from "@/components/ui/coin-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DAILY_BONUS_COINS } from "@/lib/auth/account";
import { cn } from "@/lib/utils";
import { LogoMark } from "./brand";
import { useOsint } from "./osint-provider";

const iconButton =
  "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-glass-border bg-glass text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function NavMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={iconButton} aria-label="Open navigation menu">
        <Menu className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 glass-strong p-1.5">
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
          <Link to="/">
            <Home aria-hidden />
            Home
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
          <Link to="/" hash="tools">
            <Wrench aria-hidden />
            Tools
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
          <Link to="/" hash="categories">
            <Grid2x2 aria-hidden />
            Categories
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
          <Link to="/dashboard">
            <BarChart3 aria-hidden />
            Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
          <Link to="/about">
            <Info aria-hidden />
            About
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountControls() {
  const navigate = useNavigate();
  const {
    loading,
    user,
    displayName,
    avatarUrl,
    initials,
    coins,
    dailyBonusAvailable,
    claimDailyBonus,
    signOut,
  } = useAuth();
  const [claiming, setClaiming] = useState(false);

  if (loading) {
    return <div className="skeleton-shimmer h-10 w-24 shrink-0 rounded-xl" aria-hidden />;
  }

  if (user === null) {
    return (
      <Link
        to="/login"
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-brand px-3.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <LogIn className="size-4" aria-hidden />
        <span>Sign in</span>
      </Link>
    );
  }

  const handleClaim = async () => {
    if (claiming || !dailyBonusAvailable) return;
    setClaiming(true);
    try {
      const res = await claimDailyBonus();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.claimed) {
        toast.success(`+${DAILY_BONUS_COINS} daily bonus coins claimed!`);
      } else {
        toast.info("Daily bonus already claimed today.");
      }
    } finally {
      setClaiming(false);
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

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Link
        to="/profile"
        aria-label={`${coins} coins${dailyBonusAvailable ? ", daily bonus available" : ""}`}
        className="relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-glass-border bg-glass px-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <CoinIcon className="w-5 text-[11px]" />
        <span>{coins}</span>
        {dailyBonusAvailable && (
          <span
            className="size-2 rounded-full bg-success"
            title="Daily bonus available"
            aria-hidden
          />
        )}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-glass-border bg-glass px-2 pr-2.5 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={`Account menu for ${displayName}`}
        >
          <Avatar className="size-7 border border-glass-border">
            {avatarUrl !== null && <AvatarImage src={avatarUrl} alt={displayName} />}
            <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate font-medium md:inline">{displayName}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 glass-strong p-1.5">
          <DropdownMenuLabel className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="truncate text-xs font-normal text-muted-foreground">{user.email}</p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="cursor-pointer rounded-lg">
            <Link to="/profile">
              <User aria-hidden />
              Profile & Coins
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!dailyBonusAvailable || claiming}
            onSelect={() => {
              void handleClaim();
            }}
            className="cursor-pointer rounded-lg"
          >
            <Gift aria-hidden />
            {claiming
              ? "Claiming..."
              : dailyBonusAvailable
                ? `Claim +${DAILY_BONUS_COINS} daily bonus`
                : "Daily bonus claimed"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              void handleSignOut();
            }}
            className="cursor-pointer rounded-lg text-destructive focus:text-destructive"
          >
            <LogOut aria-hidden />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function SiteHeader() {
  const { setPaletteOpen } = useOsint();

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 print-hide">
      <div className="glass mx-auto max-w-6xl px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 rounded-xl pr-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <LogoMark />
            <span className="text-base font-semibold tracking-tight">N1LUX OSINT</span>
          </Link>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ml-auto hidden h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-glass-border bg-glass px-3 text-sm text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring sm:flex sm:max-w-xs"
          >
            <Search className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-left">Search tools</span>
            <kbd className="shrink-0 rounded-md border border-glass-border px-1.5 py-0.5 font-mono text-[11px]">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={cn(iconButton, "ml-auto sm:hidden")}
            aria-label="Search tools"
          >
            <Search className="size-4" />
          </button>

          <AccountControls />

          <NavMenu />
        </div>
      </div>
    </header>
  );
}
