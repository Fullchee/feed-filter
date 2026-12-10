import { describe, expect, test } from "bun:test";
import worker, { type Fetch, handle, type KeyValueStore } from "#src/index.ts";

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

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    get: async (key) => values.get(key) ?? null,
    put: async (key, value) => {
      values.set(key, value);
    },
  };
}

async function filteredFeed(
  feed: string,
  scores: Record<string, number | Response>,
  query = "",
  store = memoryStore(),
) {
  const response = await handle(new Request(`${WORKER_URL}${query}`), fakeRfd(feed, scores), store);
  return response.text();
}

async function noUpstream(): Promise<Response> {
  throw new Error("the page makes no upstream calls");
}

async function pageAt(query: string, store = memoryStore()): Promise<string> {
  const response = await handle(new Request(`https://example.com/${query}`), noUpstream, store);
  expect(response.headers.get("content-type")).toStartWith("text/html");
  return response.text();
}

async function save(store: KeyValueStore, fields: [string, string][]): Promise<Response> {
  const form = new FormData();
  for (const [name, value] of fields) form.append(name, value);
  return handle(
    new Request("https://example.com/", { method: "POST", body: form }),
    noUpstream,
    store,
  );
}

function wordRowsOf(page: string): (string | undefined)[] {
  return [...page.matchAll(/<li><input name="exclude" value="([^"]*)"/g)].map((match) => match[1]);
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
    const response = await handle(new Request(WORKER_URL), fakeRfd(feedOf(), {}), memoryStore());
    expect(response.headers.get("content-type")).toStartWith("application/atom+xml");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });

  test("returns 502 when the upstream feed fails", async () => {
    const response = await handle(
      new Request(WORKER_URL),
      async () => new Response("down", { status: 503 }),
      memoryStore(),
    );
    expect(response.status).toBe(502);
  });

  test("returns 404 for any other path", async () => {
    const response = await worker.fetch(new Request("https://example.com/other"), {
      SETTINGS: memoryStore(),
    });
    expect(response.status).toBe(404);
  });

  test("drops deals below the minimum score in the URL", async () => {
    const body = await filteredFeed(feedOf(entry(1), entry(2)), { "1": 4, "2": 5 }, "?minScore=5");
    expect(body).not.toContain("Deal 1");
    expect(body).toContain("Deal 2");
  });

  test("skips score lookups when the minimum score is empty", async () => {
    const body = await filteredFeed(feedOf(entry(1)), { "1": -50 }, "?minScore=");
    expect(body).toContain("Deal 1");
  });

  test("uses the default minimum score when the URL has no number", async () => {
    const body = await filteredFeed(feedOf(entry(1)), { "1": -1 }, "?minScore=abc");
    expect(body).not.toContain("Deal 1");
  });

  test("drops titles with the words in the URL instead of the defaults", async () => {
    const body = await filteredFeed(
      feedOf(entry(1, "Cheap TV (YMMV)"), entry(2, "Costco price error"), entry(3, "Costcoish")),
      { "1": 5, "2": 5, "3": 5 },
      "?exclude=costco, $1.99",
    );
    expect(body).toContain("Cheap TV (YMMV)");
    expect(body).not.toContain("Costco price error");
    expect(body).toContain("Costcoish");
  });

  test("treats regex characters in a word as plain text", async () => {
    const body = await filteredFeed(
      feedOf(entry(1, "Gum for $1.99"), entry(2, "Gum for $1x99")),
      { "1": 5, "2": 5 },
      "?exclude=$1.99",
    );
    expect(body).not.toContain("$1.99");
    expect(body).toContain("$1x99");
  });

  test("keeps every title when the word list is empty", async () => {
    const body = await filteredFeed(feedOf(entry(1, "YMMV")), { "1": 5 }, "?exclude=");
    expect(body).toContain("YMMV");
  });
});

describe("filter page", () => {
  test("shows the default filters and a feed URL that uses the saved words", async () => {
    const page = await pageAt("");
    expect(page).not.toContain('name="forum"');
    expect(page).toContain('name="minScore" type="number" value="0"');
    expect(wordRowsOf(page)).toEqual(["targeted", "ymmv"]);
    expect(page).toContain('id="exclude" name="exclude" placeholder="Add a word or phrase"');
    expect(page).toContain('value="https://example.com/rfd/forum/9?minScore=0"');
  });

  test("saves each word lower case, sorted and without repeats, then shows them", async () => {
    const store = memoryStore();
    const response = await save(store, [
      ["minScore", ""],
      ["exclude", "YMMV"],
      ["exclude", "Costco West"],
      ["exclude", "cat litter, ymmv"],
      ["exclude", "<b>"],
    ]);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://example.com/?minScore=");
    const page = await pageAt("?minScore=", store);
    expect(wordRowsOf(page)).toEqual(["&lt;b&gt;", "cat litter", "costco west", "ymmv"]);
    expect(page).toContain('aria-label="Delete costco west"');
    expect(page).toContain('name="minScore" type="number" value=""');
  });

  test("changes the existing feed URL when the words are saved", async () => {
    const store = memoryStore();
    const feed = feedOf(entry(1, "Cat litter sale"), entry(2, "YMMV deal"), entry(3));
    const scores = { "1": 5, "2": 5, "3": 5 };
    await save(store, [["exclude", "cat litter"]]);
    const body = await filteredFeed(feed, scores, "?minScore=0", store);
    expect(body).not.toContain("Cat litter sale");
    expect(body).toContain("YMMV deal");
    expect(body).toContain("Deal 3");
  });

  test("turns the word filter off when every word is deleted", async () => {
    const store = memoryStore();
    await save(store, [["exclude", ""]]);
    expect(wordRowsOf(await pageAt("", store))).toEqual([]);
    const body = await filteredFeed(feedOf(entry(1, "YMMV")), { "1": 5 }, "", store);
    expect(body).toContain("YMMV");
  });

  test("keeps the word list of a feed URL that has its own exclude param", async () => {
    const store = memoryStore();
    await save(store, [["exclude", "lego"]]);
    const feed = feedOf(entry(1, "Lego set"), entry(2, "Costco deal"));
    const body = await filteredFeed(feed, { "1": 5, "2": 5 }, "?exclude=costco", store);
    expect(body).toContain("Lego set");
    expect(body).not.toContain("Costco deal");
  });
});
