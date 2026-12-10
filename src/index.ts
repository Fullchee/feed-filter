import { z } from "zod";
import { dropEntries, pointSelfLinkAt, titleOf, topicIdOf } from "#src/feed.ts";
import { DEFAULT_FILTERS, type Filters, filtersFrom, hasExcludedWord } from "#src/filters.ts";
import { filterPage } from "#src/page.ts";

const RFD = "https://forums.redflagdeals.com";
const FORUM_PATH = /^\/rfd\/forum\/(\d+)$/;
const CACHE_SECONDS = 300;
const UPSTREAM_REQUEST = {
  headers: { "user-agent": "feed-filter/1.0" },
  cf: { cacheTtl: CACHE_SECONDS },
};

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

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

function servePage(url: URL): Response {
  const forum = url.searchParams.get("forum") ?? "";
  const forumId = /^\d+$/.test(forum) ? forum : DEFAULT_FILTERS.forumId;
  return new Response(filterPage(filtersFrom(url.searchParams, forumId), url.origin), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export async function handle(request: Request, fetchFn: Fetch): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/") return servePage(url);
  const forumId = FORUM_PATH.exec(url.pathname)?.[1];
  if (forumId === undefined) {
    return new Response("Not found. Open / to build a filtered feed URL.", { status: 404 });
  }
  const filters = filtersFrom(url.searchParams, forumId);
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
  fetch: (request: Request) => handle(request, fetch),
};
