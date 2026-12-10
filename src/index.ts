import { z } from "zod";
import { dropEntries, pointSelfLinkAt, titleOf, topicIdOf } from "#src/feed.ts";
import {
  DEFAULT_FILTERS,
  type Filters,
  filtersFrom,
  hasExcludedWord,
  normalizedWords,
} from "#src/filters.ts";
import { filterPage } from "#src/page.ts";

const RFD = "https://forums.redflagdeals.com";
const FORUM_PATH = /^\/rfd\/forum\/(\d+)$/;
const CACHE_SECONDS = 300;
const UPSTREAM_REQUEST = {
  headers: { "user-agent": "feed-filter/1.0" },
  cf: { cacheTtl: CACHE_SECONDS },
};

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

// The slice of Cloudflare's KVNamespace the Worker uses, so tests can pass an in-memory map.
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface Env {
  SETTINGS: KeyValueStore;
}

const SAVED_WORDS_KEY = "excludedWords";
const SavedWords = z.array(z.string());

// Nothing saved yet means the defaults, so feeds behave as they did before the first save.
async function loadSavedWords(store: KeyValueStore): Promise<string[]> {
  const saved = await store.get(SAVED_WORDS_KEY);
  if (saved === null) return DEFAULT_FILTERS.excludedWords;
  return SavedWords.parse(JSON.parse(saved));
}

const TopicResponse = z.object({ topic: z.object({ score: z.number() }) });

// A failed score lookup keeps the deal: hiding a good deal costs more than showing a bad one.
async function scoresBelow(minScore: number, entry: string, fetchFn: Fetch): Promise<boolean> {
  const topicId = topicIdOf(entry);
  if (topicId === undefined) return false;
  try {
    const response = await fetchFn(`${RFD}/api/topics/${topicId}`, UPSTREAM_REQUEST);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return TopicResponse.parse(await response.json()).topic.score < minScore;
  } catch (error) {
    console.warn(`Kept topic ${topicId}: score lookup failed`, error);
    return false;
  }
}

async function isUnwanted(entry: string, filters: Filters, fetchFn: Fetch): Promise<boolean> {
  if (hasExcludedWord(titleOf(entry), filters.excludedWords)) return true;
  if (filters.minScore === undefined) return false;
  return scoresBelow(filters.minScore, entry, fetchFn);
}

async function servePage(url: URL, store: KeyValueStore): Promise<Response> {
  const filters = filtersFrom(
    url.searchParams,
    DEFAULT_FILTERS.forumId,
    await loadSavedWords(store),
  );
  return new Response(filterPage(filters, url.origin), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// Saving the words changes every feed URL without an `exclude` param, so readers need no new URL.
async function saveFilters(request: Request, store: KeyValueStore): Promise<Response> {
  const form = await request.formData();
  const textOf = (name: string) =>
    form.getAll(name).filter((value): value is string => typeof value === "string");
  await store.put(SAVED_WORDS_KEY, JSON.stringify(normalizedWords(textOf("exclude"))));
  const params = new URLSearchParams({ minScore: textOf("minScore")[0] ?? "" });
  return Response.redirect(new URL(`/?${params.toString()}`, request.url), 303);
}

export async function handle(
  request: Request,
  fetchFn: Fetch,
  store: KeyValueStore,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/") {
    return request.method === "POST" ? saveFilters(request, store) : servePage(url, store);
  }
  const forumId = FORUM_PATH.exec(url.pathname)?.[1];
  if (forumId === undefined) {
    return new Response("Not found. Open / to build a filtered feed URL.", { status: 404 });
  }
  const filters = filtersFrom(url.searchParams, forumId, await loadSavedWords(store));
  const upstream = await fetchFn(`${RFD}/feed/forum/${forumId}`, UPSTREAM_REQUEST);
  if (!upstream.ok) {
    return new Response(`Red Flag Deals returned ${upstream.status}`, { status: 502 });
  }
  const feed = await dropEntries(await upstream.text(), (entry) =>
    isUnwanted(entry, filters, fetchFn),
  );
  return new Response(pointSelfLinkAt(feed, request.url), {
    headers: {
      "content-type": "application/atom+xml; charset=utf-8",
      "cache-control": `public, max-age=${CACHE_SECONDS}`,
    },
  });
}

export default {
  fetch: (request: Request, env: Env) => handle(request, fetch, env.SETTINGS),
};
