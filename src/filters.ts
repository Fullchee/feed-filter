// A feed URL carries its minimum score in the query string. Hidden words come from the saved list,
// unless the URL has its own `exclude` param.
export interface Filters {
  forumId: string;
  // Deals scoring below this drop out. Undefined turns the score filter off.
  minScore: number | undefined;
  excludedWords: string[];
}

export const DEFAULT_FILTERS: Filters = {
  forumId: "9",
  minScore: 0,
  excludedWords: ["targeted", "ymmv"],
};

// A missing param means the default, so feed URLs made before the filter page keep their behaviour.
// An empty param turns that filter off.
export function filtersFrom(
  params: URLSearchParams,
  forumId: string,
  savedWords: string[],
): Filters {
  const excludeParams = params.getAll("exclude");
  return {
    forumId,
    minScore: minScoreFrom(params.get("minScore")),
    excludedWords: excludeParams.length === 0 ? savedWords : normalizedWords(excludeParams),
  };
}

function minScoreFrom(value: string | null): number | undefined {
  if (value === null) return DEFAULT_FILTERS.minScore;
  if (value.trim() === "") return undefined;
  const score = Number(value);
  return Number.isFinite(score) ? score : DEFAULT_FILTERS.minScore;
}

// The filter page sends one `exclude` field per word; older feed URLs send one comma-separated param.
// Matching ignores case, so lower case and sorting only make the list easier to read and edit.
export function normalizedWords(values: string[]): string[] {
  const words = values.flatMap((value) =>
    value.split(",").flatMap((word) => word.trim().toLowerCase() || []),
  );
  return [...new Set(words)].toSorted();
}

export function feedPathOf(filters: Filters): string {
  const params = new URLSearchParams({
    minScore: filters.minScore?.toString() ?? "",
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
