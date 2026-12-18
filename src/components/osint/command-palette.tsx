import { useNavigate } from "@tanstack/react-router";
import { BarChart3, FileText, History, Info, LogIn } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { CoinIcon } from "@/components/ui/coin-icon";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getCategoryLabel, getTool, TOOLS } from "@/lib/osint/tools";
import { useOsint } from "./osint-provider";

/** Ctrl+K palette: jump to any tool, re-run a recent search or run an action. */
export function CommandPalette() {
  const { paletteOpen, setPaletteOpen, openTool, prefs } = useOsint();
  const { user, coins } = useAuth();
  const navigate = useNavigate();
  const recent = prefs.history.slice(0, 5);

  const go = (run: () => void | Promise<void>) => {
    setPaletteOpen(false);
    void run();
  };

  return (
    <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
      <DialogContent className="top-[20%] translate-y-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search tools, recent searches and actions.
        </DialogDescription>
        <Command className="bg-transparent">
          <CommandInput placeholder="Jump to a tool or action" className="h-12" />
          <CommandList className="max-h-[360px] p-1">
            <CommandEmpty>No matching tool or action.</CommandEmpty>
            <CommandGroup heading="Tools">
              {TOOLS.map((tool) => (
                <CommandItem
                  key={tool.id}
                  value={`${tool.name} ${tool.keywords.join(" ")}`}
                  onSelect={() => openTool(tool.id)}
                  className="cursor-pointer rounded-lg py-2.5"
                >
                  <tool.icon aria-hidden />
                  <span>{tool.name}</span>
                  <CommandShortcut className="tracking-normal">
                    {getCategoryLabel(tool.category)}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
            {recent.length > 0 && (
              <CommandGroup heading="Recent searches">
                {recent.map((entry) => {
                  const tool = getTool(entry.toolId);
                  if (tool === undefined) return null;
                  return (
                    <CommandItem
                      key={entry.id}
                      value={`recent ${tool.name} ${entry.query}`}
                      onSelect={() => openTool(tool.id, entry.query)}
                      className="cursor-pointer rounded-lg py-2.5"
                    >
                      <History aria-hidden />
                      <span className="min-w-0 truncate">{entry.query}</span>
                      <CommandShortcut className="tracking-normal">{tool.name}</CommandShortcut>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            <CommandGroup heading="Actions">
              {user !== null ? (
                <CommandItem
                  onSelect={() => go(() => navigate({ to: "/profile" }))}
                  className="cursor-pointer rounded-lg py-2.5"
                >
                  <CoinIcon className="w-4 text-[10px]" animate={false} />
                  Profile & Coins ({coins})
                </CommandItem>
              ) : (
                <CommandItem
                  onSelect={() => go(() => navigate({ to: "/login" }))}
                  className="cursor-pointer rounded-lg py-2.5"
                >
                  <LogIn aria-hidden />
                  Sign in or create account
                </CommandItem>
              )}
              <CommandItem
                onSelect={() => go(() => navigate({ to: "/dashboard" }))}
                className="cursor-pointer rounded-lg py-2.5"
              >
                <BarChart3 aria-hidden />
                Go to dashboard
              </CommandItem>
              <CommandItem
                onSelect={() => go(() => navigate({ to: "/about" }))}
                className="cursor-pointer rounded-lg py-2.5"
              >
                <Info aria-hidden />
                About N1LUX OSINT
              </CommandItem>
              <CommandItem
                onSelect={() => go(() => navigate({ to: "/disclaimer" }))}
                className="cursor-pointer rounded-lg py-2.5"
              >
                <FileText aria-hidden />
                Read the disclaimer
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
