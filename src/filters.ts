// A feed URL carries its filters in the query string, so each reader subscription keeps its own.
export interface Filters {
  forumId: string;
  // Deals scoring below this drop out. Undefined turns the score filter off.
  minScore: number | undefined;
  excludedWords: string[];
}

export const DEFAULT_FILTERS: Filters = {
  forumId: "9",
  minScore: 0,
  excludedWords: ["YMMV", "targeted"],
};

// A missing param means the default, so feed URLs made before the filter page keep their behaviour.
// An empty param turns that filter off.
export function filtersFrom(params: URLSearchParams, forumId: string): Filters {
  return {
    forumId,
    minScore: minScoreFrom(params.get("minScore")),
    excludedWords: excludedWordsFrom(params.get("exclude")),
  };
}

function minScoreFrom(value: string | null): number | undefined {
  if (value === null) return DEFAULT_FILTERS.minScore;
  if (value.trim() === "") return undefined;
  const score = Number(value);
  return Number.isFinite(score) ? score : DEFAULT_FILTERS.minScore;
}

function excludedWordsFrom(value: string | null): string[] {
  if (value === null) return DEFAULT_FILTERS.excludedWords;
  return value
    .split(",")
    .map((word) => word.trim())
    .filter((word) => word !== "");
}

export function feedPathOf(filters: Filters): string {
  const params = new URLSearchParams({
    minScore: filters.minScore?.toString() ?? "",
    exclude: filters.excludedWords.join(","),
  });
  return `/rfd/forum/${filters.forumId}?${params.toString()}`;
}

export function hasExcludedWord(title: string, excludedWords: string[]): boolean {
  if (excludedWords.length === 0) return false;
  const alternatives = excludedWords.map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // Match whole words only, so "target" does not drop "targeting".
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`,
    "iu",
  );
  return pattern.test(title);
}
