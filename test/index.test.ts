import { describe, expect, test } from "bun:test";
import worker, { type Fetch, handle } from "#src/index.ts";

const WORKER_URL = "https://feed-filter.example.workers.dev/rfd/forum/9";

function entry(topicId: number, title = `Deal ${topicId}`): string {
  return `<entry>
    <id>https://forums.redflagdeals.com/viewtopic.php?t=${topicId}&amp;p=1#p1</id>
    <title>${title}</title>
  </entry>
  `;
}

function feedOf(...entries: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <link rel="self" type="application/atom+xml" href="https://forums.redflagdeals.com/feed/forum/9" />
  <title>Hot Deals</title>
  ${entries.join("")}</feed>`;
}

function fakeRfd(feed: string, scores: Record<string, number | Response>): Fetch {
  return async (url) => {
    if (url.endsWith("/feed/forum/9")) return new Response(feed);
    const topicId = /\/api\/topics\/(\d+)$/.exec(url)?.[1] ?? "";
    const score = scores[topicId];
    if (score instanceof Response) return score;
    if (score === undefined) return new Response("missing", { status: 404 });
    return Response.json({ topic: { score } });
  };
}

async function filteredFeed(feed: string, scores: Record<string, number | Response>) {
  return (await handle(new Request(WORKER_URL), fakeRfd(feed, scores))).text();
}

describe("handle", () => {
  test("drops deals with a negative score and keeps zero or positive ones", async () => {
    const body = await filteredFeed(feedOf(entry(1), entry(2), entry(3)), {
      "1": -2,
      "2": 0,
      "3": 5,
    });
    expect(body).not.toContain("Deal 1");
    expect(body).toContain("Deal 2");
    expect(body).toContain("Deal 3");
    expect(body).toEndWith("</feed>");
  });

  test.each(["Free pizza (YMMV)", "Targeted: $10 off", "Coupon <![CDATA[ymmv]]>"])(
    "drops a deal whose title says %s, whatever the case",
    async (title) => {
      const body = await filteredFeed(feedOf(entry(1, title), entry(2)), { "1": 5, "2": 5 });
      expect(body).not.toContain(title);
      expect(body).toContain("Deal 2");
    },
  );

  test("keeps an entry with no title", async () => {
    const body = await filteredFeed(feedOf("<entry><id>other</id></entry>"), {});
    expect(body).toContain("<entry>");
  });

  test("keeps a deal whose score lookup fails or returns an unexpected shape", async () => {
    const body = await filteredFeed(feedOf(entry(1), entry(2)), {
      "2": Response.json({ topic: {} }),
    });
    expect(body).toContain("Deal 1");
    expect(body).toContain("Deal 2");
  });

  test("keeps an entry with no topic id", async () => {
    const body = await filteredFeed(feedOf("<entry><id>other</id><title>Odd</title></entry>"), {});
    expect(body).toContain("Odd");
  });

  test("points the self link at the filtered feed so readers stay subscribed to it", async () => {
    const body = await filteredFeed(feedOf(), {});
    expect(body).toContain(`href="${WORKER_URL}"`);
  });

  test("returns an Atom feed that readers may cache for five minutes", async () => {
    const response = await handle(new Request(WORKER_URL), fakeRfd(feedOf(), {}));
    expect(response.headers.get("content-type")).toStartWith("application/atom+xml");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });

  test("returns 502 when the upstream feed fails", async () => {
    const response = await handle(
      new Request(WORKER_URL),
      async () => new Response("down", { status: 503 }),
    );
    expect(response.status).toBe(502);
  });

  test("returns 404 for any other path", async () => {
    const response = await worker.fetch(new Request("https://example.com/"));
    expect(response.status).toBe(404);
  });
});
