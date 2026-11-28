import data from "../data/rankings.json";
import watchedData from "../data/watched.json";
import { withBase } from "./site";

export interface RankingItem {
  id: string;
  source: "tmdb" | "anilist";
  mediaType: "movie" | "tv" | "anime";
  title: string;
  originalTitle: string;
  year: number | null;
  releaseDate: string | null;
  poster: string | null;
  overview: string;
  genres: string[];
  countries: string[];
  directors: string[];
  cast: string[];
  rating: number | null;
  ratingCount: number;
  duration: string | null;
  episodes: number | null;
  format: string;
  detailUrl: string;
  rank: number;
}

export interface RankingsData {
  updatedAt: string;
  updatedAtLabel: string;
  source: string;
  movies: RankingItem[];
  tv: RankingItem[];
  anime: RankingItem[];
}

export const rankingsData = data as RankingsData;
export const staticWatchedIds: string[] = Array.isArray(watchedData)
  ? watchedData.map((item) => String(item))
  : [];
export const movieRankings = rankingsData.movies;
export const tvRankings = rankingsData.tv;
export const animeRankings = rankingsData.anime;

export function rankingPosterSrc(item: RankingItem): string {
  return item.poster || withBase("/movies/placeholder.svg");
}
