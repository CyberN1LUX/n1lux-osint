/*
 * From Uiverse.io by carlosepcc - https://uiverse.io/carlosepcc/ugly-vampirebat-30
 * MIT License, Copyright (c) carlosepcc, carlosepcc (Ing. Carlos Enrique), carlosepcc (Ing. Carlos Enrique)
 */

import { cn } from "@/lib/utils";

type CoinIconProps = {
  className?: string;
  animate?: boolean;
};

/** Gold `$` coin badge adapted from Uiverse.io. */
export function CoinIcon({ className, animate = false }: CoinIconProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "loader inline-flex aspect-square w-8 shrink-0 items-center justify-center rounded-full border-r-2 border-yellow-500 bg-yellow-300 text-sm font-bold leading-none text-yellow-700 select-none",
        animate && "animate-bounce motion-reduce:animate-none",
        className,
      )}
    >
      $
    </span>
  );
}
