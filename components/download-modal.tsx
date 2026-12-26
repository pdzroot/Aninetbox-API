"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, X, AlertCircle, CheckCircle2, Volume2, Film } from "lucide-react";

interface QualityOption {
  height: number;
  label: string;
  bandwidth: number;
  estimatedBytes: number;
  estimatedMb: string;
}

interface AudioOption {
  code: string;
  name: string;
  language: string;
  groupId: string;
  isDefault: boolean;
}

interface DownloadInfoResponse {
  success: boolean;
  title?: string;
  duration?: number;
  qualities?: QualityOption[];
  audios?: AudioOption[];
  hasSeparateAudio?: boolean;
  ffmpegAvailable?: boolean;
  error?: string;
}

interface DownloadModalProps {
  open: boolean;
  onClose: () => void;
  baseDownloadUrl: string;
  initialAudio: string;
  initialQuality: string;
}

function buildInfoUrl(baseUrl: string): string {
  const url = new URL(baseUrl, window.location.origin);
  url.searchParams.set("info", "1");
  return url.pathname + url.search;
}

function buildFinalDownloadUrl(baseUrl: string, audioValue: string, qualityHeight: number): string {
  const url = new URL(baseUrl, window.location.origin);
  url.searchParams.delete("info");
  if (qualityHeight > 0) url.searchParams.set("quality", String(qualityHeight));
  else url.searchParams.delete("quality");

  // Replace audio="..." path segment if present, otherwise set query param
  let pathname = url.pathname;
  if (/\/audio=[^/]+/i.test(pathname)) {
    pathname = pathname.replace(/\/audio=[^/]+/i, `/audio="${encodeURIComponent(audioValue)}"`);
  } else {
    url.searchParams.set("audio", audioValue);
  }
  return pathname + url.search;
}

function extractFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {}
  }
  const asciiMatch = disposition.match(/filename="([^"]+)"/i);
  if (asciiMatch?.[1]) return asciiMatch[1];
  return fallback;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

const STANDARD_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "ja", name: "Japanese" },
  { code: "hi", name: "Hindi" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "kn", name: "Kannada" },
  { code: "ml", name: "Malayalam" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "pl", name: "Polish" },
];

export function DownloadModal({
  open,
  onClose,
  baseDownloadUrl,
  initialAudio,
  initialQuality,
}: DownloadModalProps) {
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<DownloadInfoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedAudio, setSelectedAudio] = useState<string>(initialAudio || "english");
  const [selectedQuality, setSelectedQuality] = useState<number>(parseInt(initialQuality || "0", 10) || 0);

  const [downloading, setDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [downloadDone, setDownloadDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDownloadStatus(null);
    setDownloadDone(false);
    setDownloading(false);
    setLoading(true);
    setInfo(null);

    const ctrl = new AbortController();
    fetch(buildInfoUrl(baseDownloadUrl), { signal: ctrl.signal })
      .then(async (res) => {
        const data: DownloadInfoResponse = await res.json().catch(() => ({
          success: false,
          error: `Server returned invalid response (${res.status})`,
        }));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to load download options (${res.status})`);
        }
        setInfo(data);

        // Preselect matching audio if available
        if (data.audios && data.audios.length > 0) {
          const normInit = (initialAudio || "").toLowerCase();
          const matched = data.audios.find(
            (a) =>
              a.name.toLowerCase() === normInit ||
              a.code.toLowerCase() === normInit ||
              a.language.toLowerCase() === normInit ||
              (normInit === "sub" && a.code === "ja") ||
              (normInit === "dub" && a.code === "en")
          );
          setSelectedAudio(matched ? matched.name.toLowerCase() : data.audios[0].name.toLowerCase());
        } else {
          setSelectedAudio(initialAudio || "english");
        }

        // Preselect matching quality or highest available
        if (data.qualities && data.qualities.length > 0) {
          const wanted = parseInt(initialQuality || "0", 10) || 0;
          const matchedQ = wanted > 0 ? data.qualities.find((q) => q.height === wanted) : null;
          setSelectedQuality(matchedQ ? matchedQ.height : data.qualities[0].height);
        } else {
          setSelectedQuality(0);
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Failed to fetch available qualities and audio tracks");
      })
      .finally(() => {
        setLoading(false);
      });

    return () => ctrl.abort();
  }, [open, baseDownloadUrl, initialAudio, initialQuality]);

  if (!open) return null;

  const handleStartDownload = async () => {
    setError(null);
    setDownloadDone(false);
    setDownloading(true);
    setDownloadStatus("Preparing video stream...");

    try {
      const targetUrl = buildFinalDownloadUrl(baseDownloadUrl, selectedAudio, selectedQuality);
      const res = await fetch(targetUrl);
      const contentType = (res.headers.get("content-type") || "").toLowerCase();

      // Prevent ever saving a JSON error response as a video file
      if (!res.ok || contentType.includes("application/json")) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          errData?.error || `Download failed (HTTP ${res.status}). No video stream was returned.`
        );
      }

      if (!contentType.includes("video/") && !contentType.includes("octet-stream")) {
        throw new Error(`Unexpected response type: ${contentType || "unknown"}`);
      }

      setDownloadStatus("Downloading video...");
      const blob = await res.blob();
      if (blob.size < 1024) {
        throw new Error("Downloaded file was empty or too small. Please try another audio or quality.");
      }

      const ext = contentType.includes("mp2t") ? "ts" : "mp4";
      const fallbackName = `${(info?.title || "video").replace(/[\\/:*?"<>|]+/g, " ")} [${selectedAudio.toUpperCase()}].${ext}`;
      const filename = extractFilename(res.headers.get("content-disposition"), fallbackName);

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);

      setDownloadDone(true);
      setDownloadStatus(`Downloaded ${(blob.size / (1024 * 1024)).toFixed(1)} MB (${filename})`);
    } catch (err: any) {
      setError(err?.message || "Download failed. Please try again.");
      setDownloadStatus(null);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950/95 text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Download className="w-4 h-4 text-indigo-400 shrink-0" />
            <h2 id="download-modal-title" className="text-[15px] font-semibold truncate">
              {info?.title || "Download Video"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Close download dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {loading && (
            <div className="flex flex-col items-center justify-center py-8 gap-3 text-zinc-400 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <span>Fetching qualities, real file sizes &amp; audio languages...</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-[13px] text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {!loading && info && (
            <>
              {info.duration ? (
                <p className="text-[12px] text-zinc-400">
                  Duration: <span className="text-zinc-200 font-medium">{formatDuration(info.duration)}</span>
                </p>
              ) : null}

              {/* Info if separate audio & no ffmpeg */}
              {info.hasSeparateAudio && info.ffmpegAvailable === false && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] text-amber-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    This server uses a separate audio track and <code>ffmpeg</code> is not installed on the host. Clicking download will automatically try muxed fallback servers (<code>buzz</code> / <code>yuri</code>).
                  </span>
                </div>
              )}

              {/* Audio / Dub Language Selector — always available */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wider text-zinc-400">
                  <Volume2 className="w-3.5 h-3.5" />
                  Voice / Audio Language
                </label>
                {(() => {
                  const seen = new Set<string>();
                  const merged: { code: string; name: string; detected: boolean }[] = [];
                  for (const a of info.audios || []) {
                    const key = a.name.toLowerCase();
                    if (!seen.has(key)) {
                      seen.add(key);
                      merged.push({ code: a.code, name: a.name, detected: true });
                    }
                  }
                  for (const s of STANDARD_LANGUAGES) {
                    const key = s.name.toLowerCase();
                    if (!seen.has(key)) {
                      seen.add(key);
                      merged.push({ code: s.code, name: s.name, detected: false });
                    }
                  }
                  return (
                    <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                      {merged.map((a) => {
                        const val = a.name.toLowerCase();
                        const active = selectedAudio === val;
                        return (
                          <button
                            key={`${a.code}-${a.name}`}
                            type="button"
                            onClick={() => setSelectedAudio(val)}
                            className={`px-3 py-2 rounded-xl border text-left text-[13px] transition ${
                              active
                                ? "border-indigo-400 bg-indigo-500/20 text-white font-medium"
                                : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate">{a.name}</span>
                              {a.detected && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                                  LIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400 uppercase">{a.code}</div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Quality Selector with real MB */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wider text-zinc-400">
                  <Film className="w-3.5 h-3.5" />
                  Video Quality &amp; Size
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(info.qualities || []).map((q) => {
                    const active = selectedQuality === q.height;
                    return (
                      <button
                        key={`${q.height}-${q.bandwidth}`}
                        type="button"
                        onClick={() => setSelectedQuality(q.height)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-[13px] transition ${
                          active
                            ? "border-indigo-400 bg-indigo-500/20 text-white"
                            : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        <span className="font-semibold">{q.label}</span>
                        <span className="text-[12px] font-mono text-zinc-300">{q.estimatedMb}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {downloadStatus && (
                <div
                  className={`flex items-start gap-2 rounded-xl p-3 text-[12.5px] ${
                    downloadDone
                      ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-200"
                      : "bg-indigo-500/10 border border-indigo-500/30 text-indigo-200"
                  }`}
                >
                  {downloadDone ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-indigo-400" />
                  )}
                  <span className="break-all">{downloadStatus}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/10 bg-white/[0.02]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-full text-[13px] text-zinc-300 hover:text-white hover:bg-white/10 transition"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleStartDownload}
            disabled={loading || downloading || !info}
            className="btn-solid h-9 px-5 rounded-full text-[13px] font-semibold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {downloading ? "Downloading..." : "Download Video"}
          </button>
        </div>
      </div>
    </div>
  );
}
