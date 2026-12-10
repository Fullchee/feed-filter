# AGENTS.md

Playbook: `~/personal-projects/home/docs/playbooks/cloudflare-worker.md`. Add lessons that apply to every project of this type there, not here.

feed-filter is a Cloudflare Worker that serves filtered copies of RSS and Atom feeds.

## Feeds

- `/rfd/forum/<id>`: the Red Flag Deals forum feed without deals whose score is below zero or whose title has `YMMV` or `targeted`. The feed has no scores, so the Worker reads each topic's score from `https://forums.redflagdeals.com/api/topics/<id>`.
- `/`: a form that builds a Hot Deals feed URL with `minScore` and `exclude` query params. A missing param means the default above, so old subscriptions keep working.

## Commands

- `bun run check`: format, lint and typecheck.
- `bun test --coverage`: tests, with a 100% coverage gate in `bunfig.toml`.
- `bun run dev`: local Worker on `http://localhost:8787`.
- `bun run deploy`: deploy from the laptop with wrangler.

## Rules

- Keep the feed XML as text and cut whole `<entry>` blocks. Do not parse and rebuild it: a round trip changes CDATA and namespaces that readers rely on.
- Keep a deal when its score lookup fails.
- Send `user-agent: feed-filter/1.0` upstream, never a personal name or email.

## Issue tracking

- Issues: `docs/agents/issue-tracker.md`.
- Labels: `docs/agents/triage-labels.md`.
- Domain docs: `docs/agents/domain.md`.

## Failure log
