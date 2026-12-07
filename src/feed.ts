const ENTRY = /<entry>[\s\S]*?<\/entry>\s*/g;
const SELF_LINK = /(<link rel="self"[^>]*href=")[^"]*(")/;

export async function dropEntries(
  feed: string,
  isUnwanted: (entry: string) => Promise<boolean>,
): Promise<string> {
  const verdicts = await Promise.all((feed.match(ENTRY) ?? []).map(isUnwanted));
  let index = 0;
  return feed.replace(ENTRY, (entry) => (verdicts[index++] === true ? "" : entry));
}

// Readers treat rel="self" as the subscription URL, so it must point here, not upstream.
export function pointSelfLinkAt(feed: string, url: string): string {
  return feed.replace(SELF_LINK, `$1${url.replaceAll("&", "&amp;")}$2`);
}

export function topicIdOf(entry: string): string | undefined {
  return /<id>[^<]*[?&]t=(\d+)/.exec(entry)?.[1];
}

export function titleOf(entry: string): string {
  return /<title[^>]*>([\s\S]*?)<\/title>/.exec(entry)?.[1] ?? "";
}
