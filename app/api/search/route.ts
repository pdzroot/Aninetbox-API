import { NextRequest, NextResponse } from "next/server";
import { searchTmdb } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("query") || "").trim();
  const type = searchParams.get("type");

  if (!query || (type !== "movie" && type !== "tv")) {
    return NextResponse.json({ success: false, error: "query and type=movie|tv are required" }, { status: 400 });
  }

  try {
    const results = (await searchTmdb(query, type)).slice(0, 10).map((r) => ({
      id: r.id,
      title: r.title || r.name,
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w185${r.poster_path}` : null,
      year: (r.release_date || r.first_air_date || "").slice(0, 4) || null,
    }));
    return NextResponse.json({ success: true, results });
  } catch {
    return NextResponse.json({ success: false, error: "Search failed" }, { status: 502 });
  }
}
