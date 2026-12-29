import axios from "axios";

const TMDB_API_KEY = "4e44d9029b1270a757cddc766a1bcb63";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

export interface TmdbMovie {
  id: number;
  title: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  year?: string;
  poster?: string | null;
  backdrop?: string | null;
  runtime?: number;
  vote_average?: number;
  genres?: string[];
}

export interface TmdbTvSeason {
  season_number: number;
  name: string;
  episode_count: number;
  poster_path?: string | null;
}

export interface TmdbTv {
  id: number;
  name: string;
  original_name?: string;
  overview?: string;
  first_air_date?: string;
  year?: string;
  poster?: string | null;
  backdrop?: string | null;
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: TmdbTvSeason[];
  vote_average?: number;
  genres?: string[];
}

const tmdbCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 30 * 60 * 1000; // 30 mins
const MAX_CACHE_ENTRIES = 500;

function setTmdbCache(key: string, data: any) {
  if (tmdbCache.size >= MAX_CACHE_ENTRIES) {
    // Evict oldest entry to prevent unbounded memory growth / OOM crashes
    const oldestKey = tmdbCache.keys().next().value;
    if (oldestKey !== undefined) tmdbCache.delete(oldestKey);
  }
  tmdbCache.set(key, { data, timestamp: Date.now() });
}

export async function getTmdbMovie(tmdbId: number): Promise<TmdbMovie | null> {
  const cacheKey = `movie_${tmdbId}`;
  const cached = tmdbCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    const res = await axios.get(`${TMDB_BASE_URL}/movie/${tmdbId}?api_key=${TMDB_API_KEY}`, {
      timeout: 12000,
    });
    const d = res.data;
    const year = d.release_date ? d.release_date.split("-")[0] : undefined;
    const movie: TmdbMovie = {
      id: d.id,
      title: d.title || d.original_title || `Movie ${tmdbId}`,
      original_title: d.original_title,
      overview: d.overview,
      release_date: d.release_date,
      year,
      poster: d.poster_path ? `${TMDB_IMAGE_BASE}/w500${d.poster_path}` : null,
      backdrop: d.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${d.backdrop_path}` : null,
      runtime: d.runtime,
      vote_average: d.vote_average,
      genres: d.genres?.map((g: any) => g.name) || [],
    };
    setTmdbCache(cacheKey, { data: movie, timestamp: Date.now() });
    return movie;
  } catch (err: any) {
    return null;
  }
}

export async function getTmdbTv(tmdbId: number): Promise<TmdbTv | null> {
  const cacheKey = `tv_${tmdbId}`;
  const cached = tmdbCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    const res = await axios.get(`${TMDB_BASE_URL}/tv/${tmdbId}?api_key=${TMDB_API_KEY}`, {
      timeout: 12000,
    });
    const d = res.data;
    const year = d.first_air_date ? d.first_air_date.split("-")[0] : undefined;
    const tv: TmdbTv = {
      id: d.id,
      name: d.name || d.original_name || `TV Show ${tmdbId}`,
      original_name: d.original_name,
      overview: d.overview,
      first_air_date: d.first_air_date,
      year,
      poster: d.poster_path ? `${TMDB_IMAGE_BASE}/w500${d.poster_path}` : null,
      backdrop: d.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${d.backdrop_path}` : null,
      number_of_seasons: d.number_of_seasons,
      number_of_episodes: d.number_of_episodes,
      seasons: (d.seasons || [])
        .filter((s: any) => s.season_number > 0)
        .map((s: any) => ({
          season_number: s.season_number,
          name: s.name,
          episode_count: s.episode_count,
          poster_path: s.poster_path ? `${TMDB_IMAGE_BASE}/w300${s.poster_path}` : null,
        })),
      vote_average: d.vote_average,
      genres: d.genres?.map((g: any) => g.name) || [],
    };
    setTmdbCache(cacheKey, { data: tv, timestamp: Date.now() });
    return tv;
  } catch (err: any) {
    return null;
  }
}

export async function searchTmdb(query: string, type: "movie" | "tv" | "multi" = "multi"): Promise<any[]> {
  const res = await axios.get(`${TMDB_BASE_URL}/search/${type}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`, {
    timeout: 5000,
  });
  return res.data?.results || [];
}

export interface TmdbCatalogItem {
  id: number;
  tmdbId: number;
  type: "movie" | "tv";
  title: string;
  originalTitle?: string;
  overview?: string;
  releaseDate?: string;
  year?: string;
  poster: string | null;
  backdrop: string | null;
  rating: number;
  popularity: number;
  originalLanguage?: string;
  embedUrl: string;
  m3u8Url: string;
  playUrl: string;
  downloadUrl: string;
}

function mapCatalogItem(d: any, type: "movie" | "tv", audio = "hindi"): TmdbCatalogItem {
  const id = Number(d.id);
  const title = (type === "movie" ? d.title || d.original_title : d.name || d.original_name) || `${type.toUpperCase()} ${id}`;
  const releaseDate = (type === "movie" ? d.release_date : d.first_air_date) || undefined;
  const year = releaseDate ? releaseDate.split("-")[0] : undefined;
  const safeAudio = encodeURIComponent(audio);

  const embedUrl =
    type === "movie"
      ? `/embed/movie/${id}/audio="${safeAudio}"`
      : `/embed/tv/${id}/1/audio="${safeAudio}"?season=1`;
  const m3u8Url =
    type === "movie"
      ? `/meu8/movie/${id}/audio="${safeAudio}"`
      : `/meu8/tv/${id}/1/audio="${safeAudio}"?season=1`;
  const playUrl =
    type === "movie"
      ? `/api/movie/play?tmdb_id=${id}&audio=${safeAudio}`
      : `/api/tv/play?tmdb_id=${id}&season=1&episode=1&audio=${safeAudio}`;
  const downloadUrl =
    type === "movie"
      ? `/api/download/movie/${id}/audio="${safeAudio}"`
      : `/api/download/tv/${id}/1/audio="${safeAudio}"?season=1`;

  return {
    id,
    tmdbId: id,
    type,
    title,
    originalTitle: type === "movie" ? d.original_title : d.original_name,
    overview: d.overview || "",
    releaseDate,
    year,
    poster: d.poster_path ? `${TMDB_IMAGE_BASE}/w500${d.poster_path}` : null,
    backdrop: d.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${d.backdrop_path}` : null,
    rating: typeof d.vote_average === "number" ? Math.round(d.vote_average * 10) / 10 : 0,
    popularity: typeof d.popularity === "number" ? Math.round(d.popularity * 10) / 10 : 0,
    originalLanguage: d.original_language,
    embedUrl,
    m3u8Url,
    playUrl,
    downloadUrl,
  };
}

export async function getTmdbIndiaCatalog(options: {
  mode: "trending" | "popular";
  type: "all" | "movie" | "tv";
  region?: string;
  page?: number;
  lang?: string;
}): Promise<{
  page: number;
  totalPages: number;
  totalResults: number;
  region: string;
  type: "all" | "movie" | "tv";
  results: TmdbCatalogItem[];
}> {
  const region = (options.region || "IN").toUpperCase();
  const page = Math.max(1, Math.min(500, options.page || 1));
  const lang = (options.lang || "").trim().toLowerCase();
  const mode = options.mode;
  const type = options.type;

  const cacheKey = `catalog_${mode}_${type}_${region}_${page}_${lang}`;
  const cached = tmdbCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const fetchOne = async (mediaType: "movie" | "tv") => {
    const params = new URLSearchParams({
      api_key: TMDB_API_KEY,
      page: String(page),
      include_adult: "false",
    });

    if (mode === "popular" || lang) {
      params.set("sort_by", "popularity.desc");
      params.set("watch_region", region);
      if (region === "IN") {
        params.set("with_origin_country", "IN");
      } else {
        params.set("region", region);
      }
      if (lang) params.set("with_original_language", lang);
      const res = await axios.get(`${TMDB_BASE_URL}/discover/${mediaType}?${params.toString()}`, {
        timeout: 8000,
      });
      return {
        items: (res.data?.results || []).map((d: any) => mapCatalogItem(d, mediaType, lang === "en" ? "english" : "hindi")),
        totalPages: res.data?.total_pages || 1,
        totalResults: res.data?.total_results || 0,
      };
    }

    // Trending mode for India: prioritize India-origin popular recent releases, sorted by popularity
    const today = new Date().toISOString().slice(0, 10);
    params.set("sort_by", "popularity.desc");
    params.set("watch_region", region);
    if (region === "IN") {
      params.set("with_origin_country", "IN");
    } else {
      params.set("region", region);
    }
    if (mediaType === "movie") params.set("primary_release_date.lte", today);
    else params.set("first_air_date.lte", today);

    const res = await axios.get(`${TMDB_BASE_URL}/discover/${mediaType}?${params.toString()}`, {
      timeout: 8000,
    });
    return {
      items: (res.data?.results || []).map((d: any) => mapCatalogItem(d, mediaType, "hindi")),
      totalPages: res.data?.total_pages || 1,
      totalResults: res.data?.total_results || 0,
    };
  };

  let results: TmdbCatalogItem[] = [];
  let totalPages = 1;
  let totalResults = 0;

  if (type === "all") {
    const [movies, tv] = await Promise.all([fetchOne("movie"), fetchOne("tv")]);
    results = [...movies.items, ...tv.items].sort((a, b) => b.popularity - a.popularity);
    totalPages = Math.max(movies.totalPages, tv.totalPages);
    totalResults = movies.totalResults + tv.totalResults;
  } else {
    const data = await fetchOne(type);
    results = data.items;
    totalPages = data.totalPages;
    totalResults = data.totalResults;
  }

  const payload = {
    page,
    totalPages,
    totalResults,
    region,
    type,
    results,
  };
  setTmdbCache(cacheKey, { data: payload, timestamp: Date.now() });
  return payload;
}
