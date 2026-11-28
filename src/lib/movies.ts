import data from "../data/movies.json";
import { withBase } from "./site";

export interface Movie {
  id: string;
  title: string;
  originalTitle: string;
  year: string | null;
  poster: string | null;
  posterLocal: string | null;
  releaseDate: string | null;
  releaseDateLabel: string | null;
  genres: string[];
  countries: string[];
  directors: string[];
  actors: string[];
  duration: string | null;
  rating: number | null;
  ratingCount: number;
  shortComment: string;
  doubanUrl: string;
}

export interface MoviesData {
  updatedAt: string;
  updatedAtLabel: string;
  source: string;
  sourceUrl: string;
  totalAvailable: number;
  movies: Movie[];
}

export const moviesData = data as MoviesData;
export const movies = moviesData.movies;

export function posterSrc(movie: Movie): string {
  if (movie.posterLocal) return withBase(movie.posterLocal);
  return movie.poster || withBase("/movies/placeholder.svg");
}

export function formatRatingCount(count: number): string {
  if (!count) return "0";
  if (count >= 10000) {
    const value = count / 10000;
    const text = value >= 100 ? Math.round(value).toString() : value.toFixed(1).replace(/\.0$/, "");
    return `${text}万`;
  }
  return count.toLocaleString("zh-CN");
}

export function todayInShanghai(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function movieDateLabel(movie: Movie, today: string): string {
  if (!movie.releaseDate) return movie.releaseDateLabel || "热映中";
  if (movie.releaseDate === today) return "今日上映";
  return movie.releaseDateLabel || movie.releaseDate;
}
