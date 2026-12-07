import { z } from "zod";
import { dropEntries, pointSelfLinkAt, titleOf, topicIdOf } from "#src/feed.ts";

const RFD = "https://forums.redflagdeals.com";
const FORUM_PATH = /^\/rfd\/forum\/(\d+)$/;
const CACHE_SECONDS = 300;
const UPSTREAM_REQUEST = {
  headers: { "user-agent": "feed-filter/1.0" },
  cf: { cacheTtl: CACHE_SECONDS },
};

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const UNWANTED_TITLE = /\b(ymmv|targeted)\b/i;

const TopicResponse = z.object({ topic: z.object({ score: z.number() }) });

// A failed score lookup keeps the deal: hiding a good deal costs more than showing a bad one.
async function hasNegativeScore(entry: string, fetchFn: Fetch): Promise<boolean> {
  const topicId = topicIdOf(entry);
  if (topicId === undefined) return false;
  try {
    const response = await fetchFn(`${RFD}/api/topics/${topicId}`, UPSTREAM_REQUEST);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return TopicResponse.parse(await response.json()).topic.score < 0;
  } catch (error) {
    console.warn(`Kept topic ${topicId}: score lookup failed`, error);
    return false;
  }
}

async function isUnwanted(entry: string, fetchFn: Fetch): Promise<boolean> {
  return UNWANTED_TITLE.test(titleOf(entry)) || (await hasNegativeScore(entry, fetchFn));
}

export async function handle(request: Request, fetchFn: Fetch): Promise<Response> {
  const forumId = FORUM_PATH.exec(new URL(request.url).pathname)?.[1];
  if (forumId === undefined) {
    return new Response("Not found. Try /rfd/forum/9 for Hot Deals.", { status: 404 });
  }
  const upstream = await fetchFn(`${RFD}/feed/forum/${forumId}`, UPSTREAM_REQUEST);
  if (!upstream.ok) {
    return new Response(`Red Flag Deals returned ${upstream.status}`, { status: 502 });
  }
  const feed = await dropEntries(await upstream.text(), (entry) => isUnwanted(entry, fetchFn));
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
