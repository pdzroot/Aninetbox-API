import { NextRequest, NextResponse } from "next/server";
import { getTmdbIndiaCatalog } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawType = (searchParams.get("type") || "all").toLowerCase();
    const type: "all" | "movie" | "tv" =
      rawType === "movie" || rawType === "tv" ? rawType : "all";
    const region = (searchParams.get("region") || "IN").toUpperCase();
    const page = parseInt(searchParams.get("page") || "1", 10) || 1;
    const lang = searchParams.get("lang") || "";

    const data = await getTmdbIndiaCatalog({
      mode: "trending",
      type,
      region,
      page,
      lang,
    });

    return NextResponse.json(
      { success: true, mode: "trending", ...data },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Failed to fetch trending catalog",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
