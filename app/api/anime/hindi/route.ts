import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Optional adapter route for a separately hosted Renime-API service
 * (Hindi / Tamil / Telugu anime catalog & embeds).
 *
 * Configure `RENIME_API_URL` in environment variables (e.g. https://your-renime.up.railway.app).
 * Usage:
 *   GET /api/anime/hindi?action=search&q=naruto&provider=animesalt
 *   GET /api/anime/hindi?action=home&provider=animesalt
 *   GET /api/anime/hindi?action=info&id=<id>&provider=animesalt
 *   GET /api/anime/hindi?action=episodes&id=<id>&season=1&provider=animesalt
 *   GET /api/anime/hindi?action=embed&id=<id>&provider=animesalt
 *   GET /api/anime/hindi?action=providers
 */
export async function GET(request: NextRequest) {
  const baseUrl = (process.env.RENIME_API_URL || "").trim().replace(/\/+$/, "");
  if (!baseUrl) {
    return NextResponse.json(
      {
        success: false,
        code: "RENIME_NOT_CONFIGURED",
        error:
          "RENIME_API_URL is not configured. Deploy Renime-API separately and set RENIME_API_URL in your host environment variables.",
      },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const { searchParams } = new URL(request.url);
  const action = (searchParams.get("action") || "home").toLowerCase();
  const provider = searchParams.get("provider") || "animesalt";
  const q = searchParams.get("q") || "";
  const id = searchParams.get("id") || "";
  const season = searchParams.get("season") || "1";

  let targetPath = "/api/home";
  const outParams = new URLSearchParams();
  if (provider) outParams.set("provider", provider);

  switch (action) {
    case "health":
      targetPath = "/api/health";
      outParams.delete("provider");
      break;
    case "providers":
      targetPath = "/api/providers";
      outParams.delete("provider");
      break;
    case "home":
      targetPath = "/api/home";
      break;
    case "search":
      if (!q.trim()) {
        return NextResponse.json(
          { success: false, code: "MISSING_QUERY", error: "Provide q parameter for search" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      targetPath = "/api/search";
      outParams.set("q", q);
      break;
    case "info":
      if (!id.trim()) {
        return NextResponse.json(
          { success: false, code: "MISSING_ID", error: "Provide id parameter for info" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      targetPath = `/api/info/${encodeURIComponent(id)}`;
      break;
    case "episodes":
      if (!id.trim()) {
        return NextResponse.json(
          { success: false, code: "MISSING_ID", error: "Provide id parameter for episodes" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      targetPath = `/api/episodes/${encodeURIComponent(id)}/${encodeURIComponent(season)}`;
      break;
    case "embed":
      if (!id.trim()) {
        return NextResponse.json(
          { success: false, code: "MISSING_ID", error: "Provide id parameter for embed" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      targetPath = `/api/embed/${encodeURIComponent(id)}`;
      break;
    default:
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_ACTION",
          error: "Supported actions: health, providers, home, search, info, episodes, embed",
        },
        { status: 400, headers: CORS_HEADERS }
      );
  }

  const query = outParams.toString();
  const targetUrl = `${baseUrl}${targetPath}${query ? `?${query}` : ""}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(targetUrl, { signal: ctrl.signal, cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      return NextResponse.json(
        {
          success: false,
          code: "RENIME_UPSTREAM_ERROR",
          error: data?.error || `Renime-API returned HTTP ${res.status}`,
        },
        { status: res.ok ? 502 : res.status, headers: CORS_HEADERS }
      );
    }
    return NextResponse.json(data, { status: 200, headers: CORS_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        code: "RENIME_UNREACHABLE",
        error: err?.name === "AbortError" ? "Renime-API request timed out" : err?.message || "Failed to reach Renime-API",
      },
      { status: 502, headers: CORS_HEADERS }
    );
  } finally {
    clearTimeout(timer);
  }
}
