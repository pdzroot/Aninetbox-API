"use client";

import { useEffect, useState } from "react";
import { getAnimeSeasons, type AnimeSeason } from "@/lib/anime-seasons";

/** Seasons of an anime, plus which of them the given ID is. Empty while unknown. */
export function useAnimeSeasons({ anilistId, malId }: { anilistId?: number | null; malId?: number | null }) {
  const [seasons, setSeasons] = useState<AnimeSeason[]>([]);

  const current = seasons.find((s) => (anilistId ? s.anilistId === anilistId : Boolean(malId) && s.malId === malId));

  useEffect(() => {
    // Picking another season of the same anime needs no new lookup
    if (current) return;
    setSeasons([]);
    if (!anilistId && !malId) return;
    const ctrl = new AbortController();
    // Short delay so typing an ID doesn't send a request per keystroke
    const timer = setTimeout(() => {
      getAnimeSeasons({ anilistId, malId }, ctrl.signal)
        .then((data) => {
          if (!ctrl.signal.aborted) setSeasons(data.seasons);
        })
        // No season list only means no season dropdown; playback is unaffected
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [anilistId, malId]);

  return { seasons: current ? seasons : [], current };
}
