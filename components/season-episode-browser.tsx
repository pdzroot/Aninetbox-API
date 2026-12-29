"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface SeasonOptionItem {
  key: string | number;
  label: string;
  episodeCount: number;
}

interface SeasonEpisodeBrowserProps {
  seasons: SeasonOptionItem[];
  selectedSeasonKey: string | number;
  currentEpisode: number;
  onSelectSeason: (seasonKey: string | number) => void;
  onSelectEpisode: (episode: number) => void;
}

export function SeasonEpisodeBrowser({
  seasons,
  selectedSeasonKey,
  currentEpisode,
  onSelectSeason,
  onSelectEpisode,
}: SeasonEpisodeBrowserProps) {
  if (!seasons || seasons.length === 0) return null;

  const activeSeason =
    seasons.find((s) => String(s.key) === String(selectedSeasonKey)) || seasons[0];
  const episodeCount = Math.max(1, Math.min(activeSeason?.episodeCount || 1, 2000));
  const episodes = Array.from({ length: episodeCount }, (_, i) => i + 1);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md p-3 sm:p-4 space-y-3">
      {/* Single-line horizontal Season bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 shrink-0 pr-1">
          Season
        </span>
        {seasons.map((s) => {
          const active = String(s.key) === String(activeSeason.key);
          return (
            <button
              key={String(s.key)}
              type="button"
              onClick={() => onSelectSeason(s.key)}
              className={cn(
                "h-8 px-3.5 rounded-full text-[12.5px] font-medium whitespace-nowrap shrink-0 transition border",
                active
                  ? "bg-white text-black border-white shadow-sm"
                  : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10 hover:text-white"
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Numbered Episode grid (1, 2, 3...) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400">
          <span className="font-semibold">Episodes</span>
          <span className="font-mono text-zinc-500">{episodeCount}</span>
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5 max-h-56 overflow-y-auto pr-1">
          {episodes.map((ep) => {
            const active = ep === currentEpisode;
            return (
              <button
                key={ep}
                type="button"
                onClick={() => onSelectEpisode(ep)}
                className={cn(
                  "h-9 rounded-lg text-[13px] font-semibold tabular-nums transition border",
                  active
                    ? "bg-indigo-500 text-white border-indigo-400 shadow-sm"
                    : "bg-white/5 text-zinc-300 border-white/10 hover:bg-white/15 hover:text-white"
                )}
              >
                {ep}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
