import { NextRequest, NextResponse } from "next/server";
import { getTmdbTv } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const rawId = request.nextUrl.searchParams.get("id") || request.nextUrl.searchParams.get("tmdb_id");
  const tmdbId = Number(rawId);

  if (!rawId || !Number.isFinite(tmdbId) || tmdbId <= 0) {
    return NextResponse.json(
      { success: false, error: "Valid numeric id (or tmdb_id) query parameter is required" },
      { status: 400 }
    );
  }

  try {
    const tv = await getTmdbTv(tmdbId);
    if (!tv) {
      return NextResponse.json(
        { success: false, error: "TV show not found" },
        { status: 404 }
      );
    }

    const seasons = (Array.isArray(tv.seasons) ? tv.seasons : []).filter(
      (s) => s && typeof s.season_number === "number" && s.season_number > 0
    );
    const totalFromSeasons = seasons.reduce(
      (sum, s) => sum + (Number(s.episode_count) || 0),
      0
    );

    return NextResponse.json({
      success: true,
      id: tv.id,
      name: tv.name,
      totalSeasons: seasons.length || tv.number_of_seasons || 1,
      totalEpisodes: tv.number_of_episodes || totalFromSeasons || 0,
      seasons: seasons.map((s) => {
        const rawPoster = (s as any).poster_path;
        const posterUrl =
          typeof rawPoster === "string" && rawPoster
            ? rawPoster.startsWith("http")
              ? rawPoster
              : `https://image.tmdb.org/t/p/w342${rawPoster}`
            : null;
        return {
          season_number: s.season_number,
          name: s.name || `Season ${s.season_number}`,
          episode_count: Number(s.episode_count) || 0,
          air_date: (s as any).air_date || null,
          poster_path: posterUrl,
        };
      }),
    });
  } catch (err: any) {
    console.error("[/api/tv/details] error:", err?.message || err);
    return NextResponse.json(
      { success: false, error: "Failed to load TV show details" },
      { status: 500 }
    );
  }
}
