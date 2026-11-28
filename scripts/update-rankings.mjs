#!/usr/bin/env node
/**
 * 抓取 TMDB + AniList 全球影视榜单，生成 src/data/rankings.json。
 *
 * 用法:
 *   npm run update:rankings
 *
 * 数据源:
 *   - TMDB: https://api.themoviedb.org/3
 *   - AniList: https://graphql.anilist.co
 *
 * 说明:
 *   - 电影/电视剧：TMDB discover 按评分降序，vote_count.gte=3000，各取前 100。
 *   - 动漫：TMDB 动画电影/剧集 + AniList 高分榜，去重后取前 50。
 *   - 需要在 .env 中配置 TMDB_API_TOKEN（或 TMDB_API_KEY）。
 *   - 本地访问 TMDB 如需代理，在 .env 中配置 HTTPS_PROXY。
 */

import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { configureProxy, loadEnvFile, requireTmdbCredentials, ROOT } from "./lib/env.mjs";

const DATA_FILE = path.join(ROOT, "src", "data", "rankings.json");
const TMDB_API = "https://api.themoviedb.org/3";
const ANILIST_API = "https://graphql.anilist.co";

const MOVIE_LIMIT = 100;
const TV_LIMIT = 100;
const ANIME_LIMIT = 50;
const VOTE_COUNT_MIN = 3000;
const ANIME_VOTE_COUNT_MIN = 1000;
const CONCURRENCY = 6;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let authHeaders = {};
let tmdbApiKey = "";

function pad(value) {
  return String(value).padStart(2, "0");
}

function todayInShanghai() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatDateTimeShanghai(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(/\//g, "-");
}

function cleanText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

function stripHtml(value) {
  return String(value || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
}

function normalizeTitle(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\u3400-\u9fff]/g, "");
}

function dateOnly(value) {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function yearOf(value) {
  const iso = dateOnly(value);
  return iso ? Number(iso.slice(0, 4)) : null;
}

function posterUrl(value, size = "w500") {
  return value ? `https://image.tmdb.org/t/p/${size}${value}` : null;
}

const COUNTRY_NAMES = {
  US: "美国", GB: "英国", CN: "中国大陆", JP: "日本", KR: "韩国", FR: "法国", DE: "德国",
  IN: "印度", IT: "意大利", ES: "西班牙", HK: "中国香港", TW: "中国台湾", CA: "加拿大",
  AU: "澳大利亚", RU: "俄罗斯", NZ: "新西兰", IE: "爱尔兰", SE: "瑞典", NO: "挪威",
  DK: "丹麦", FI: "芬兰", NL: "荷兰", BE: "比利时", CH: "瑞士", AT: "奥地利", PL: "波兰",
  CZ: "捷克", HU: "匈牙利", RO: "罗马尼亚", GR: "希腊", TR: "土耳其", IL: "以色列",
  IR: "伊朗", SA: "沙特阿拉伯", AE: "阿联酋", EG: "埃及", ZA: "南非", NG: "尼日利亚",
  BR: "巴西", AR: "阿根廷", MX: "墨西哥", CL: "智利", CO: "哥伦比亚", PE: "秘鲁",
  TH: "泰国", VN: "越南", PH: "菲律宾", ID: "印度尼西亚", MY: "马来西亚", SG: "新加坡",
  PK: "巴基斯坦", BD: "孟加拉国", LK: "斯里兰卡", KZ: "哈萨克斯坦", UA: "乌克兰",
  BY: "白俄罗斯", RS: "塞尔维亚", HR: "克罗地亚", BG: "保加利亚", SK: "斯洛伐克",
  SI: "斯洛文尼亚", LT: "立陶宛", LV: "拉脱维亚", EE: "爱沙尼亚", IS: "冰岛",
  LU: "卢森堡", MT: "马耳他", CY: "塞浦路斯", GE: "格鲁吉亚", AM: "亚美尼亚",
  AZ: "阿塞拜疆", UZ: "乌兹别克斯坦", KG: "吉尔吉斯斯坦", TJ: "塔吉克斯坦",
  MN: "蒙古", NP: "尼泊尔", BT: "不丹", MM: "缅甸", KH: "柬埔寨", LA: "老挝",
  CU: "古巴", JM: "牙买加", DO: "多米尼加", VE: "委内瑞拉", EC: "厄瓜多尔",
  BO: "玻利维亚", PY: "巴拉圭", UY: "乌拉圭", GT: "危地马拉", HN: "洪都拉斯",
  SV: "萨尔瓦多", NI: "尼加拉瓜", CR: "哥斯达黎加", PA: "巴拿马",
};

function countryName(code) {
  if (!code) return "";
  return COUNTRY_NAMES[String(code).toUpperCase()] || String(code);
}

const ANILIST_GENRE_NAMES = {
  Action: "动作", Adventure: "冒险", Comedy: "喜剧", Drama: "剧情", Fantasy: "奇幻",
  Horror: "恐怖", "Mahou Shoujo": "魔法少女", Mecha: "机甲", Music: "音乐",
  Mystery: "悬疑", Psychological: "心理", Romance: "爱情", "Sci-Fi": "科幻",
  "Slice of Life": "日常", Sports: "运动", Supernatural: "超自然", Thriller: "惊悚",
  School: "校园", Isekai: "异世界", Military: "军事", Historical: "历史",
  Detective: "侦探", Space: "太空", Vampire: "吸血鬼", Zombie: "丧尸",
  "Time Travel": "时间旅行", Gore: "血腥", "Martial Arts": "武术", Survival: "生存",
  "Video Game": "游戏", Reincarnation: "转生", Samurai: "武士", Ninja: "忍者",
  Idol: "偶像", "Love Triangle": "三角恋", Crossdressing: "女装", "Otaku Culture": "宅文化",
  CGDCT: "可爱日常", Medical: "医疗", Police: "警察", Educational: "教育",
  "Gag Humor": "搞笑", Parody: "戏仿", "High Stakes Game": "高风险游戏",
  Delinquents: "不良少年", "Organized Crime": "黑帮", Work: "职场",
  "Adult Cast": "成年角色", Childcare: "育儿", "Romantic Subtext": "浪漫暗示",
};

const ANILIST_FORMAT_NAMES = {
  TV: "TV", TV_SHORT: "短篇 TV", MOVIE: "剧场版", SPECIAL: "特别篇", OVA: "OVA",
  ONA: "ONA", MUSIC: "音乐", MANGA: "漫画", NOVEL: "小说", ONE_SHOT: "单篇",
};

function tmdbUrl(pathname, params = {}) {
  const url = new URL(`${TMDB_API}${pathname}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  if (!authHeaders.Authorization && tmdbApiKey) {
    url.searchParams.set("api_key", tmdbApiKey);
  }
  return url.toString();
}

async function fetchWithRetry(url, options = {}, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after") || 2);
        console.warn(`  ! 触发 TMDB 限流，等待 ${retryAfter}s...`);
        lastError = new Error("HTTP 429 rate limit");
        await sleep(retryAfter * 1000);
        continue;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status} ${url} ${body.slice(0, 160)}`);
      }
      return res;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        console.warn(`  ! 第 ${attempt} 次请求失败: ${error.message}，重试中...`);
        await sleep(800 * attempt);
      }
    }
  }
  throw lastError || new Error("request failed");
}

async function fetchJson(url, options = {}) {
  const res = await fetchWithRetry(url, options);
  return res.json();
}

async function fetchTmdb(pathname, params = {}) {
  return fetchJson(tmdbUrl(pathname, params), {
    headers: { Accept: "application/json", ...authHeaders },
  });
}

async function fetchAniList(query, variables) {
  const res = await fetchWithRetry(ANILIST_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) {
    throw new Error(`AniList GraphQL: ${JSON.stringify(json.errors).slice(0, 200)}`);
  }
  return json.data;
}

async function fetchAllPages(pathname, params, limit) {
  const results = [];
  const pages = Math.ceil(limit / 20);
  for (let page = 1; page <= pages; page += 1) {
    const data = await fetchTmdb(pathname, { ...params, page });
    results.push(...(data.results || []));
    console.log(`  ${pathname} 第 ${page}/${pages} 页，累计 ${results.length} 条`);
    if (results.length >= limit) break;
    await sleep(150);
  }
  return results.slice(0, limit);
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function uniqueById(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function filterReleased(items, dateKey) {
  const today = todayInShanghai();
  return items.filter((item) => {
    const date = dateOnly(item[dateKey]);
    return !date || date <= today;
  });
}

function sortByRating(items) {
  return items.sort((a, b) => {
    const ratingDiff = (b.rating ?? -1) - (a.rating ?? -1);
    if (ratingDiff !== 0) return ratingDiff;
    return (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
  });
}

function assignRanks(items) {
  return items.map((item, index) => ({ ...item, rank: index + 1 }));
}

function mapMovie(item, detail, genreMap, format = "电影") {
  const credits = detail?.credits || {};
  const directors = (credits.crew || [])
    .filter((person) => person.job === "Director")
    .map((person) => person.name)
    .filter(Boolean);
  const cast = (credits.cast || []).slice(0, 5).map((person) => person.name).filter(Boolean);
  const genres = (detail?.genres || item.genre_ids || [])
    .map((genre) => (typeof genre === "object" ? genre.name : genreMap.get(genre)))
    .filter(Boolean);
  const countries = (detail?.production_countries || [])
    .map((country) => countryName(country.iso_3166_1))
    .filter(Boolean);

  return {
    id: `tmdb-movie-${item.id}`,
    source: "tmdb",
    mediaType: "movie",
    title: cleanText(detail?.title || item.title || detail?.original_title || item.original_title),
    originalTitle: cleanText(detail?.original_title || item.original_title),
    year: yearOf(detail?.release_date || item.release_date),
    releaseDate: dateOnly(detail?.release_date || item.release_date),
    poster: posterUrl(detail?.poster_path || item.poster_path),
    overview: cleanText(detail?.overview || item.overview),
    genres,
    countries,
    directors,
    cast,
    rating: Number(detail?.vote_average ?? item.vote_average) || null,
    ratingCount: Number(detail?.vote_count ?? item.vote_count) || 0,
    duration: detail?.runtime ? `${detail.runtime}分钟` : null,
    episodes: null,
    format,
    detailUrl: `https://www.themoviedb.org/movie/${item.id}`,
  };
}

function mapTv(item, detail, genreMap, format = "电视剧") {
  const credits = detail?.credits || {};
  const directors = (detail?.created_by || [])
    .map((person) => person.name)
    .filter(Boolean);
  if (directors.length === 0) {
    directors.push(
      ...(credits.crew || [])
        .filter((person) => person.job === "Director")
        .map((person) => person.name)
        .filter(Boolean)
    );
  }
  const cast = (credits.cast || []).slice(0, 5).map((person) => person.name).filter(Boolean);
  const genres = (detail?.genres || item.genre_ids || [])
    .map((genre) => (typeof genre === "object" ? genre.name : genreMap.get(genre)))
    .filter(Boolean);
  const countries = (detail?.origin_country || item.origin_country || [])
    .map((country) => countryName(country))
    .filter(Boolean);
  const runtime = Array.isArray(detail?.episode_run_time)
    ? detail.episode_run_time[0]
    : detail?.episode_run_time;

  return {
    id: `tmdb-tv-${item.id}`,
    source: "tmdb",
    mediaType: "tv",
    title: cleanText(detail?.name || item.name || detail?.original_name || item.original_name),
    originalTitle: cleanText(detail?.original_name || item.original_name),
    year: yearOf(detail?.first_air_date || item.first_air_date),
    releaseDate: dateOnly(detail?.first_air_date || item.first_air_date),
    poster: posterUrl(detail?.poster_path || item.poster_path),
    overview: cleanText(detail?.overview || item.overview),
    genres,
    countries,
    directors,
    cast,
    rating: Number(detail?.vote_average ?? item.vote_average) || null,
    ratingCount: Number(detail?.vote_count ?? item.vote_count) || 0,
    duration: runtime ? `${runtime}分钟/集` : null,
    episodes: detail?.number_of_episodes ?? item.number_of_episodes ?? null,
    format,
    detailUrl: `https://www.themoviedb.org/tv/${item.id}`,
  };
}

function pickAniListTitle(title) {
  const native = cleanText(title?.native);
  const english = cleanText(title?.english);
  const romaji = cleanText(title?.romaji);
  return english || romaji || native;
}

function mapAniList(item) {
  const title = pickAniListTitle(item.title || {});
  const startDate = item.startDate?.year
    ? `${item.startDate.year}-${pad(item.startDate.month || 1)}-${pad(item.startDate.day || 1)}`
    : null;

  return {
    id: `anilist-${item.id}`,
    source: "anilist",
    mediaType: "anime",
    title: cleanText(title),
    originalTitle: cleanText(item.title?.native || item.title?.romaji || item.title?.english),
    year: item.startDate?.year || null,
    releaseDate: startDate,
    poster: item.coverImage?.large || item.coverImage?.extraLarge || null,
    overview: stripHtml(item.description),
    genres: (item.genres || []).map((genre) => ANILIST_GENRE_NAMES[genre] || genre),
    countries: item.countryOfOrigin ? [countryName(item.countryOfOrigin)] : [],
    directors: [],
    cast: [],
    rating: item.averageScore ? Math.round((item.averageScore / 10) * 100) / 100 : null,
    ratingCount: item.popularity || 0,
    duration: item.duration ? `${item.duration}分钟/集` : null,
    episodes: item.episodes || null,
    format: ANILIST_FORMAT_NAMES[item.format] || item.format || "动漫",
    detailUrl: item.siteUrl || `https://anilist.co/anime/${item.id}`,
  };
}

function dedupeByTitle(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const keys = [item.title, item.originalTitle]
      .map(normalizeTitle)
      .filter((key) => key.length >= 2);
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    result.push(item);
  }
  return result;
}

async function fetchDetails(items, kind, genreMap, mapFn, format) {
  let completed = 0;
  return mapLimit(items, CONCURRENCY, async (item) => {
    try {
      const detail = await fetchTmdb(`/${kind}/${item.id}`, {
        language: "zh-CN",
        append_to_response: "credits",
      });
      return mapFn(item, detail, genreMap, format);
    } catch (error) {
      console.warn(`  ! ${item.title || item.name || item.id} 详情失败: ${error.message}`);
      return mapFn(item, null, genreMap, format);
    } finally {
      completed += 1;
      if (completed % 20 === 0 || completed === items.length) {
        console.log(`  详情 ${completed}/${items.length}`);
      }
      await sleep(50);
    }
  });
}

async function main() {
  loadEnvFile();
  const proxyUrl = await configureProxy();
  if (proxyUrl) console.log(`使用代理: ${proxyUrl}`);

  const { token, apiKey } = requireTmdbCredentials();
  authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  tmdbApiKey = apiKey;

  const started = Date.now();
  const now = new Date();

  console.log("加载 TMDB 类型映射...");
  const [movieGenreData, tvGenreData] = await Promise.all([
    fetchTmdb("/genre/movie/list", { language: "zh-CN" }),
    fetchTmdb("/genre/tv/list", { language: "zh-CN" }),
  ]);
  const movieGenreMap = new Map((movieGenreData.genres || []).map((g) => [g.id, g.name]));
  const tvGenreMap = new Map((tvGenreData.genres || []).map((g) => [g.id, g.name]));

  console.log("获取电影榜单...");
  const movieItems = filterReleased(
    await fetchAllPages("/discover/movie", {
      sort_by: "vote_average.desc",
      "vote_count.gte": VOTE_COUNT_MIN,
      without_genres: "16",
      include_adult: false,
      include_video: false,
      language: "zh-CN",
    }, MOVIE_LIMIT),
    "release_date"
  );
  console.log(`  过滤后 ${movieItems.length} 部`);
  console.log("获取电影详情...");
  const movies = assignRanks(sortByRating(
    await fetchDetails(uniqueById(movieItems, (item) => item.id), "movie", movieGenreMap, mapMovie, "电影")
  ));

  console.log("获取电视剧榜单...");
  const tvItems = filterReleased(
    await fetchAllPages("/discover/tv", {
      sort_by: "vote_average.desc",
      "vote_count.gte": VOTE_COUNT_MIN,
      include_null_first_air_dates: false,
      without_genres: "16,10763,10764,10767,10766",
      language: "zh-CN",
    }, TV_LIMIT),
    "first_air_date"
  );
  console.log(`  过滤后 ${tvItems.length} 部`);
  console.log("获取电视剧详情...");
  const tv = assignRanks(sortByRating(
    await fetchDetails(uniqueById(tvItems, (item) => item.id), "tv", tvGenreMap, mapTv, "电视剧")
  ));

  console.log("获取动漫榜单...");
  const [animeMovieItems, animeTvItems, aniListData] = await Promise.all([
    fetchAllPages("/discover/movie", {
      with_genres: 16,
      sort_by: "vote_average.desc",
      "vote_count.gte": ANIME_VOTE_COUNT_MIN,
      include_adult: false,
      include_video: false,
      language: "zh-CN",
    }, 30),
    fetchAllPages("/discover/tv", {
      with_genres: 16,
      sort_by: "vote_average.desc",
      "vote_count.gte": ANIME_VOTE_COUNT_MIN,
      include_null_first_air_dates: false,
      language: "zh-CN",
    }, 30),
    fetchAniList(
      `query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { total }
          media(type: ANIME, sort: SCORE_DESC, isAdult: false) {
            id
            title { romaji english native }
            coverImage { large extraLarge color }
            description(asHtml: false)
            averageScore
            meanScore
            popularity
            startDate { year month day }
            genres
            episodes
            duration
            format
            status
            countryOfOrigin
            siteUrl
          }
        }
      }`,
      { page: 1, perPage: 50 }
    ),
  ]);

  const animeMovieDetails = await fetchDetails(
    uniqueById(filterReleased(animeMovieItems, "release_date"), (item) => item.id),
    "movie",
    movieGenreMap,
    mapMovie,
    "动画电影"
  );
  const animeTvDetails = await fetchDetails(
    uniqueById(filterReleased(animeTvItems, "first_air_date"), (item) => item.id),
    "tv",
    tvGenreMap,
    mapTv,
    "动画剧集"
  );
  const aniListItems = (aniListData?.Page?.media || []).map(mapAniList);
  const anime = assignRanks(
    sortByRating(dedupeByTitle([...animeMovieDetails, ...animeTvDetails, ...aniListItems]))
      .slice(0, ANIME_LIMIT)
  );

  const payload = {
    updatedAt: now.toISOString(),
    updatedAtLabel: formatDateTimeShanghai(now),
    source: "TMDB + AniList",
    movies,
    tv,
    anime,
  };

  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await rename(tmp, DATA_FILE);

  console.log(
    `完成：电影 ${movies.length} 部，电视剧 ${tv.length} 部，动漫 ${anime.length} 部，用时 ${Math.round((Date.now() - started) / 1000)}s`
  );
}

main().catch((error) => {
  console.error(`更新影视榜单失败: ${error.message}`);
  process.exit(1);
});
