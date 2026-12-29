# AGENTS.md

Playbook: the `fz:playbook` skill, page `cloudflare-worker`. Add lessons that apply to every project of this type there, not here.

feed-filter is a Cloudflare Worker that serves filtered copies of RSS and Atom feeds.

## Feeds

- `/rfd/forum/<id>`: the Red Flag Deals forum feed without deals whose score is below zero or whose title has `YMMV` or `targeted`. The feed has no scores, so the Worker reads each topic's score from `https://forums.redflagdeals.com/api/topics/<id>`.
- `/`: a form that saves the hidden-word list to the `SETTINGS` KV namespace and builds a Hot Deals feed URL with a `minScore` param. Anyone with the page can change the list; the owner chose no protection.
- A feed URL without an `exclude` param uses the saved list, so a save changes existing subscriptions. A URL with `exclude` keeps its own list. A missing `minScore` means the default.

## Commands

- `bun run check`: format, lint and typecheck.
- `bun test --coverage`: tests, with a coverage report. Write one test per behavior; no coverage threshold.
- `bun run dev`: local Worker on `http://localhost:8787`.
- `bun run deploy`: deploy from the laptop with wrangler.

## Rules

- Keep the feed XML as text and cut whole `<entry>` blocks. Do not parse and rebuild it: a round trip changes CDATA and namespaces that readers rely on.
- Keep a deal when its score lookup fails.
- Send `user-agent: feed-filter/1.0` upstream, never a personal name or email.

## Agent skills

### Issue tracker

Backlog.md tasks in `backlog/`, through `bun run backlog`. Read `docs/agents/issue-tracker.md` before you create, claim or close a task.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Checks and worktrees

Read `docs/agents/checks.md` before you push, and `docs/agents/worktrees.md` when you create a worktree.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`, each created when first needed. See `docs/agents/domain.md`.

## Lessons log
