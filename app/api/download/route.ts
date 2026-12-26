import { NextRequest, NextResponse } from "next/server";
import { GET as playGET } from "@/app/api/play/route";
import { resolveFromAniListId, resolveFromMalId } from "@/lib/anime-resolver";
import { buildDownloadPlan, inspectDownloadOptions, streamDownload } from "@/lib/episode-download";
import { handleMovieDownload, handleMovieDownloadInfo, handleTvDownload, handleTvDownloadInfo } from "@/lib/media-service";
import { cleanAudioParam } from "@/lib/vidly";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "Content-Disposition, X-Episode-Duration, X-Episode-Resolution, X-Episode-Audio",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function errorResponse(status: number, code: string, error: string) {
  return NextResponse.json({ success: false, code, error }, { status, headers: CORS_HEADERS });
}

function buildFilename(title: string, episode: number, audio: string, ext: string) {
  const base = (title || "aninet-box-api").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return `${base} - E${String(episode).padStart(2, "0")} [${audio.toUpperCase()}].${ext}`;
}

function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function resolveTitle(anilistId: number | null, malId: number | null, fallback: string) {
  try {
    const mapping = anilistId ? await resolveFromAniListId(anilistId) : malId ? await resolveFromMalId(malId) : null;
    return mapping?.title || fallback;
  } catch {
    return fallback;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tmdbIdRaw = searchParams.get("tmdb_id") || searchParams.get("tmdbId");
  const mediaType = searchParams.get("type");
  const infoOnly = searchParams.get("info") === "1" || searchParams.get("info") === "true";

  if (tmdbIdRaw) {
    const tmdbId = parseInt(tmdbIdRaw, 10);
    const audio = searchParams.get("audio") || "english";
    const quality = parseInt(searchParams.get("quality") || "0", 10) || 0;

    if (mediaType === "movie" || (!searchParams.has("season") && !searchParams.has("episode") && !searchParams.has("ep"))) {
      return infoOnly
        ? handleMovieDownloadInfo(request, tmdbId, audio)
        : handleMovieDownload(request, tmdbId, audio, quality);
    }
    if (mediaType === "tv" || searchParams.has("season") || searchParams.has("episode") || searchParams.has("ep")) {
      const season = parseInt(searchParams.get("season") || searchParams.get("s") || "1", 10) || 1;
      const episode = parseInt(searchParams.get("episode") || searchParams.get("ep") || "1", 10) || 1;
      return infoOnly
        ? handleTvDownloadInfo(request, tmdbId, season, episode, audio)
        : handleTvDownload(request, tmdbId, season, episode, audio, quality);
    }
  }

  const anilistId = parseInt(searchParams.get("anilistId") || searchParams.get("anilist_id") || "", 10) || null;
  const malId = parseInt(searchParams.get("malId") || searchParams.get("mal_id") || "", 10) || null;
  const q = searchParams.get("q") || searchParams.get("title") || "";
  const episode = parseInt(searchParams.get("episode") || searchParams.get("ep") || "1", 10) || 1;
  const rawAudio = searchParams.get("audio");
  const cleanAudio = rawAudio ? cleanAudioParam(rawAudio) : { code: "en", name: "English" };
  const audio = cleanAudio.code === "ja" ? "sub" : cleanAudio.code === "en" ? "dub" : cleanAudio.code;
  const targetLangCode = cleanAudio.code;
  const server = (searchParams.get("server") || "flow").toLowerCase();
  const quality = parseInt(searchParams.get("quality") || "0", 10) || 0;

  if (!anilistId && !malId && !q) {
    return errorResponse(400, "MISSING_ID", "Provide anilistId, malId or q (anime title)");
  }

  // Reuse the /api/play m3u8 fast-path to pick the provider and get a proxied playlist URL
  const buildPlayUrl = (srv: string) => {
    const playUrl = new URL("/api/play", request.url);
    if (anilistId) playUrl.searchParams.set("anilistId", String(anilistId));
    if (malId) playUrl.searchParams.set("malId", String(malId));
    if (q) playUrl.searchParams.set("q", q);
    playUrl.searchParams.set("episode", String(episode));
    playUrl.searchParams.set("audio", audio);
    playUrl.searchParams.set("server", srv);
    playUrl.searchParams.set("format", "m3u8");
    return playUrl;
  };

  const [playRes, title] = await Promise.all([
    playGET(new NextRequest(buildPlayUrl(server).toString(), { headers: request.headers, method: "GET" })),
    resolveTitle(anilistId, malId, q),
  ]);

  const playlistUrl = playRes.headers.get("location");
  if (!playlistUrl) {
    return errorResponse(404, "CONTENT_UNAVAILABLE", "Stream source not available on any server");
  }

  if (infoOnly) {
    try {
      const info = await inspectDownloadOptions(playlistUrl, request.signal);
      return NextResponse.json(
        {
          success: true,
          title: title || `Anime ${anilistId || malId || q}`,
          server,
          ...info,
        },
        { status: 200, headers: CORS_HEADERS }
      );
    } catch (err: any) {
      return errorResponse(502, "PLAYLIST_ERROR", err?.message || "Failed to inspect stream playlist");
    }
  }

  let plan;
  try {
    plan = await buildDownloadPlan(playlistUrl, targetLangCode, quality, request.signal);
  } catch (err: any) {
    return errorResponse(502, "PLAYLIST_ERROR", err?.message || "Failed to read stream playlist");
  }
  if (plan.video.segments.length === 0) {
    return errorResponse(502, "PLAYLIST_ERROR", "Stream playlist contains no segments");
  }

  let result;
  try {
    result = streamDownload(plan, request.signal);
  } catch (err: any) {
    if (err?.message === "FFMPEG_REQUIRED") {
      // Automatically try muxed fallback servers (buzz, yuri) when ffmpeg is not installed
      const fallbacks = ["buzz", "yuri"].filter((s) => s !== server);
      let recovered = false;
      for (const fb of fallbacks) {
        try {
          const fbRes = await playGET(
            new NextRequest(buildPlayUrl(fb).toString(), { headers: request.headers, method: "GET" })
          );
          const fbPlaylist = fbRes.headers.get("location");
          if (!fbPlaylist) continue;
          const fbPlan = await buildDownloadPlan(fbPlaylist, targetLangCode, quality, request.signal);
          if (fbPlan.video.segments.length === 0) continue;
          result = streamDownload(fbPlan, request.signal);
          plan = fbPlan;
          recovered = true;
          break;
        } catch {
          // Try next fallback server
        }
      }
      if (!recovered) {
        return errorResponse(
          501,
          "FFMPEG_REQUIRED",
          "This server delivers audio as a separate track and no muxed fallback server was available. Please install ffmpeg on the API host or try another server/language."
        );
      }
    } else {
      return errorResponse(500, "DOWNLOAD_ERROR", err?.message || "Failed to start download");
    }
  }

  if (!result) {
    return errorResponse(500, "DOWNLOAD_ERROR", "Failed to start download");
  }

  const audioLabel = plan.selectedAudio?.name || audio;
  const filename = buildFilename(title, episode, audioLabel, result.container);
  return new NextResponse(result.stream, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": result.container === "mp4" ? "video/mp4" : "video/mp2t",
      "Content-Disposition": contentDisposition(filename),
      "Cache-Control": "no-store",
      "X-Episode-Duration": String(Math.round(plan.video.duration)),
      "X-Episode-Resolution": plan.height ? `${plan.height}p` : "unknown",
      "X-Episode-Audio": audioLabel,
    },
  });
}
