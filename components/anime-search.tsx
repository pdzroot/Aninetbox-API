"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";

interface SearchResult {
  id: number;
  idMal: number | null;
  title: { english: string | null; romaji: string };
  bannerImage: string | null;
  coverImage: { large: string | null } | null;
  seasonYear: number | null;
  format: string | null;
}

export function AnimeSearch({ database, onSelect }: { database: "ani" | "mal"; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");

  useEffect(() => {
    const search = query.trim();
    setResults([]);
    if (search.length < 2) {
      setStatus("idle");
      return;
    }
    setStatus("loading");
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("https://graphql.anilist.co", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            query: `query ($search: String) { Page(perPage: 10) { media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
              id idMal title { english romaji } bannerImage coverImage { large } seasonYear format } } }`,
            variables: { search },
          }),
        });
        if (!res.ok) throw new Error();
        setResults((await res.json()).data.Page.media);
        setStatus("done");
      } catch {
        if (!ctrl.signal.aborted) setStatus("error");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  // MAL mode can only use results that have a MyAnimeList ID
  const visible = database === "mal" ? results.filter((r) => r.idMal) : results;

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder="Search anime by name"
          aria-label="Search anime by name"
          className="glass-inset w-full h-9 pl-9 pr-9 rounded-full text-[13px] text-white placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-white/25"
        />
        {status === "loading" && (
          <Loader2 className="w-3.5 h-3.5 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin" />
        )}
      </div>

      {status === "error" && <p className="text-[12px] text-zinc-400 px-1">Search failed. Please try again.</p>}
      {status === "done" && visible.length === 0 && <p className="text-[12px] text-zinc-400 px-1">No anime found.</p>}

      {visible.length > 0 && (
        <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto custom-scrollbar">
          {visible.map((r) => {
            const image = r.bannerImage || r.coverImage?.large;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onSelect(String(database === "mal" ? r.idMal : r.id));
                  setQuery("");
                }}
                className="relative h-16 shrink-0 rounded-xl overflow-hidden bg-white/5 ring-1 ring-inset ring-white/10 text-left cursor-pointer group"
              >
                {image && (
                  <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity" />
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 px-2.5 pb-1.5">
                  <span className="block truncate text-[12.5px] font-semibold text-white">{r.title.english || r.title.romaji}</span>
                  <span className="block text-[10.5px] text-zinc-300">
                    {[r.format?.replace("_", " "), r.seasonYear].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
