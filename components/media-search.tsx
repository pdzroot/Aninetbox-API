"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";

interface SearchResult {
  id: number;
  title: string;
  poster: string | null;
  detail: string;
}

const LABELS = { anime: "anime", movie: "movies", tv: "TV shows" };

async function searchAnime(search: string, database: "ani" | "mal", signal: AbortSignal): Promise<SearchResult[]> {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    signal,
    body: JSON.stringify({
      query: `query ($search: String) { Page(perPage: 10) { media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
        id idMal title { english romaji } coverImage { large } seasonYear format } } }`,
      variables: { search },
    }),
  });
  if (!res.ok) throw new Error();
  return (await res.json()).data.Page.media
    // MAL mode can only use results that have a MyAnimeList ID
    .filter((m: any) => database === "ani" || m.idMal)
    .map((m: any) => ({
      id: database === "mal" ? m.idMal : m.id,
      title: m.title.english || m.title.romaji,
      poster: m.coverImage?.large ?? null,
      detail: [m.format?.replace("_", " "), m.seasonYear].filter(Boolean).join(" · "),
    }));
}

async function searchTitles(search: string, type: "movie" | "tv", signal: AbortSignal): Promise<SearchResult[]> {
  const res = await fetch(`/api/search?${new URLSearchParams({ type, query: search })}`, { signal });
  if (!res.ok) throw new Error();
  return (await res.json()).results.map((r: any) => ({ ...r, detail: r.year ?? "" }));
}

export function MediaSearch({
  kind,
  database = "ani",
  onSelect,
}: {
  kind: "anime" | "movie" | "tv";
  database?: "ani" | "mal";
  onSelect: (id: string) => void;
}) {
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
        const found =
          kind === "anime" ? await searchAnime(search, database, ctrl.signal) : await searchTitles(search, kind, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setResults(found);
        setStatus("done");
      } catch {
        if (!ctrl.signal.aborted) setStatus("error");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, kind, database]);

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder={`Search ${LABELS[kind]} by name`}
          aria-label={`Search ${LABELS[kind]} by name`}
          className="glass-inset w-full h-9 pl-9 pr-9 rounded-full text-[13px] text-white placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-white/25"
        />
        {status === "loading" && (
          <Loader2 className="w-3.5 h-3.5 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin" />
        )}
      </div>

      {status === "error" && <p className="text-[12px] text-zinc-400 px-1">Search failed. Please try again.</p>}
      {status === "done" && results.length === 0 && <p className="text-[12px] text-zinc-400 px-1">No {LABELS[kind]} found.</p>}

      {results.length > 0 && (
        <div className="flex flex-col gap-1.5 max-h-80 overflow-y-auto custom-scrollbar">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                onSelect(String(r.id));
                setQuery("");
              }}
              className="flex items-center gap-3 shrink-0 p-1.5 rounded-xl bg-white/5 hover:bg-white/10 ring-1 ring-inset ring-white/10 text-left cursor-pointer transition-colors"
            >
              <span className="w-12 aspect-[2/3] shrink-0 rounded-lg overflow-hidden bg-white/5">
                {r.poster && <img src={r.poster} alt="" className="w-full h-full object-cover" />}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-[12.5px] leading-snug font-semibold text-white">{r.title}</span>
                <span className="block mt-0.5 text-[10.5px] text-zinc-400">{r.detail}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
