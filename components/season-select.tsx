"use client";

import React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** A native <select>, so phones show their own picker and keyboards work. */
export function SeasonSelect({
  value,
  options,
  onChange,
  className,
}: {
  value: number;
  options: { value: number; label: string }[];
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex items-center min-w-0", className)}>
      <select
        aria-label="Season"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        // Keys typed here must not reach the player's shortcuts
        onKeyDown={(e) => e.stopPropagation()}
        className="appearance-none w-full h-9 pl-3.5 pr-8 rounded-full bg-zinc-900/80 border border-white/15 text-[13px] font-medium text-white truncate cursor-pointer focus:outline-none focus:ring-1 focus:ring-white/40 [color-scheme:dark]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 w-3.5 h-3.5 text-zinc-300" />
    </span>
  );
}
