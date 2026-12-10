import { type Filters, feedPathOf } from "#src/filters.ts";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function excludedWordRow(word: string): string {
  return `<li><input name="exclude" value="${escapeHtml(word)}" aria-label="Hidden word"><button type="button" class="delete" aria-label="Delete ${escapeHtml(word)}" onclick="this.parentElement.remove()">Delete</button></li>`;
}

export function filterPage(filters: Filters, origin: string): string {
  const feedUrl = escapeHtml(`${origin}${feedPathOf(filters)}`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Feed filter</title>
<style>
  :root { color-scheme: light dark; --fg: #1a1a1a; --bg: #fafafa; --muted: #666; --accent: #c8102e; --line: #ccc; }
  @media (prefers-color-scheme: dark) { :root { --fg: #eee; --bg: #151515; --muted: #999; --accent: #ff5c6c; --line: #444; } }
  body { margin: 0 auto; max-width: 36rem; padding: 2rem 16px; font: 16px/1.5 system-ui, sans-serif; color: var(--fg); background: var(--bg); }
  h1 { font-size: 1.5rem; margin: 0 0 1.5rem; }
  label { display: block; font-weight: 600; margin-top: 1.25rem; }
  small { display: block; color: var(--muted); }
  input { box-sizing: border-box; width: 100%; padding: 0.5rem; margin-top: 0.25rem; font: inherit; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 6px; }
  .words { list-style: none; margin: 0.25rem 0 0; padding: 0; }
  .words li { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.25rem; }
  .words input { margin-top: 0; }
  button.delete { margin-top: 0; color: var(--fg); background: transparent; border: 1px solid var(--line); }
  button { margin-top: 1.5rem; padding: 0.5rem 1rem; font: inherit; color: #fff; background: var(--accent); border: 0; border-radius: 6px; cursor: pointer; }
  output { display: block; margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  a { color: var(--accent); }
</style>
</head>
<body>
<h1>Red Flag Deals Hot Deals filter</h1>
<form method="post" action="/">
  <label for="minScore">Minimum score</label>
  <small>Deals below this score drop out. Leave empty to keep every score.</small>
  <input id="minScore" name="minScore" type="number" value="${filters.minScore ?? ""}">

  <label for="exclude">Hide titles with these words</label>
  <small>Edit a word in place or delete it. Case does not matter. Saving changes your feed within a few minutes, with no new URL.</small>
  <ul class="words">
    ${filters.excludedWords.map(excludedWordRow).join("\n    ")}
  </ul>
  <input id="exclude" name="exclude" placeholder="Add a word or phrase">

  <button type="submit">Save</button>
</form>
<output>
  <label for="feedUrl">Subscribe to this URL in your feed reader</label>
  <input id="feedUrl" readonly value="${feedUrl}" onfocus="this.select()">
  <p><a href="${feedUrl}">Open the feed</a></p>
</output>
</body>
</html>
`;
}
