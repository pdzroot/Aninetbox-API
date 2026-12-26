// Anime seasons are separate AniList entries linked by PREQUEL/SEQUEL relations.
// Walk that chain both ways and number the series entries in release order.

export interface AnimeSeason {
  anilistId: number;
  malId: number | null;
  title: string;
  season: number;
  /** Set when one season was released in several parts */
  part: number | null;
  year: number | null;
}

interface Media {
  id: number;
  idMal: number | null;
  format: string | null;
  episodes: number | null;
  status: string | null;
  title: { english: string | null; romaji: string | null };
  startDate: { year: number | null; month: number | null; day: number | null };
  relations: { edges: { relationType: string; node: { id: number; type: string } }[] };
}

const SERIES_FORMATS = ["TV", "TV_SHORT", "ONA"];
const FIELDS = `id idMal format episodes status title { english romaji } startDate { year month day }
  relations { edges { relationType node { id type } } }`;
const MAX_ROUNDS = 15;
const STORAGE_PREFIX = "anime_seasons:v2:";

async function queryMedia(args: string, signal?: AbortSignal): Promise<Media[]> {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: `{ Page(perPage: 50) { media(${args}, type: ANIME) { ${FIELDS} } } }` }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList responded ${res.status}`);
  const json = await res.json();
  return json?.data?.Page?.media ?? [];
}

const dateKey = (m: Media) =>
  (m.startDate.year ?? 9999) * 10000 + (m.startDate.month ?? 99) * 100 + (m.startDate.day ?? 99);

function numberSeasons(chain: Media[]): AnimeSeason[] {
  const series = chain
    // One-episode entries are specials, even when AniList files them as ONA
    .filter((m) => SERIES_FORMATS.includes(m.format ?? "") && m.episodes !== 1 && m.status !== "NOT_YET_RELEASED")
    .sort((a, b) => dateKey(a) - dateKey(b));

  const seasons: AnimeSeason[] = [];
  for (const m of series) {
    const title = m.title.english || m.title.romaji || `AniList ${m.id}`;
    const partMatch = title.match(/\b(?:part|cour)\s*([2-9])\b/i);
    const previous = seasons[seasons.length - 1];
    const part = partMatch && previous ? Number(partMatch[1]) : null;
    if (part && previous.part === null) previous.part = 1;
    seasons.push({
      anilistId: m.id,
      malId: m.idMal,
      title,
      season: previous ? previous.season + (part ? 0 : 1) : 1,
      part,
      year: m.startDate.year,
    });
  }
  return seasons;
}

export const seasonLabel = (s: AnimeSeason) => `Season ${s.season}${s.part ? ` · Part ${s.part}` : ""}`;

export interface AnimeSeasonList {
  currentId: number | null;
  seasons: AnimeSeason[];
}

/**
 * Runs in the viewer's browser: AniList rate-limits per IP, so calling it from
 * the server would make every viewer share one limit.
 */
export async function getAnimeSeasons(
  id: { anilistId?: number | null; malId?: number | null },
  signal?: AbortSignal
): Promise<AnimeSeasonList> {
  const key = STORAGE_PREFIX + (id.anilistId ? `al:${id.anilistId}` : `mal:${id.malId}`);
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return JSON.parse(saved);
  } catch {}

  const [start] = await queryMedia(id.anilistId ? `id: ${id.anilistId}` : `idMal: ${id.malId}`, signal);
  if (!start) return { currentId: null, seasons: [] };

  const chain = new Map<number, Media>([[start.id, start]]);
  let frontier = [start];
  for (let round = 0; round < MAX_ROUNDS && frontier.length; round++) {
    const next = new Set<number>();
    for (const media of frontier) {
      for (const { relationType, node } of media.relations.edges) {
        if (node.type === "ANIME" && (relationType === "PREQUEL" || relationType === "SEQUEL") && !chain.has(node.id)) {
          next.add(node.id);
        }
      }
    }
    if (!next.size) break;
    frontier = await queryMedia(`id_in: [${Array.from(next).join(",")}]`, signal);
    for (const media of frontier) chain.set(media.id, media);
  }

  const seasons = numberSeasons(Array.from(chain.values()));
  const result = { currentId: start.id, seasons };
  // Save under every season too, so switching seasons needs no new requests
  try {
    sessionStorage.setItem(key, JSON.stringify(result));
    for (const s of seasons) {
      sessionStorage.setItem(`${STORAGE_PREFIX}al:${s.anilistId}`, JSON.stringify({ currentId: s.anilistId, seasons }));
    }
  } catch {}
  return result;
}
