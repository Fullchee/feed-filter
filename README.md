# feed-filter

A Cloudflare Worker that serves filtered copies of feeds.

## Feeds

| Path           | Source                   | Filter                                                                    |
| -------------- | ------------------------ | ------------------------------------------------------------------------- |
| `/rfd/forum/9` | Red Flag Deals Hot Deals | Drops deals with a score below zero, or `YMMV` or `targeted` in the title |

Subscribe in a feed reader to `https://feed-filter.<account>.workers.dev/rfd/forum/9`. Other forum ids work too.

## Choose your own filters

Open `https://feed-filter.<account>.workers.dev/` to set the minimum score and the title words to hide. Each word has its own line that you can edit or delete. Save stores the word list in the Worker, so every feed URL without an `exclude` parameter picks up the change within a few minutes. Anyone who opens the page can change the list.

The page also makes a feed URL with your minimum score, for example `/rfd/forum/9?minScore=5`. For another forum, change the id in that URL.

- A feed URL with `exclude=ymmv,costco` keeps that word list and ignores the saved one.
- If `minScore` is missing, the Worker uses the default from the table above.
- If a parameter is empty, the Worker turns that filter off.

## How it works

1. The Worker fetches the forum's Atom feed.
2. For each entry, it reads the topic score from the Red Flag Deals JSON API.
3. It removes entries with a negative score, or with `YMMV` or `targeted` in the title (any case), and returns the rest.

Upstream responses are cached for 5 minutes. A score is a snapshot: a deal can drop below zero after your reader already fetched it.

## Develop

```sh
bun install
bun run check
bun test --coverage
bun run deploy
```
