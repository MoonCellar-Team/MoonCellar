import { normalizeSearchText } from "../../../shared/utils";
import { replaceRomanNumerals } from "./title-match.utils";

export const SEARCH_RELEVANCE_FALLBACK_TIER = 4;

export const compactSearchText = (value: string) => value.replace(/\s+/g, "");

const getWordBoundaries = (value: string) => {
  const boundaries = new Set<number>([0]);
  let position = 0;

  for (const word of value.split(/\s+/)) {
    if (!word) continue;
    position += word.length;
    boundaries.add(position);
  }

  return boundaries;
};

export const getSearchRelevanceTier = (query: string, name: string) => {
  const compactQuery = compactSearchText(query);
  const compactName = compactSearchText(name);

  if (compactName === compactQuery) return 0;

  const boundaries = getWordBoundaries(name);
  const queryLength = compactQuery.length;

  if (compactName.startsWith(compactQuery) && boundaries.has(queryLength)) {
    return 1;
  }

  let index = compactName.indexOf(compactQuery);

  while (index !== -1) {
    if (boundaries.has(index) && boundaries.has(index + queryLength)) {
      return 2;
    }

    index = compactName.indexOf(compactQuery, index + 1);
  }

  if (compactName.includes(compactQuery)) return 3;

  return SEARCH_RELEVANCE_FALLBACK_TIER;
};

export const getSearchNames = ({
  name,
  alternative_names,
}: {
  name: string;
  alternative_names?: string[] | null;
}) => {
  const names = [name, ...(alternative_names ?? [])]
    .map(normalizeSearchText)
    .filter(Boolean);

  return [...new Set(names.flatMap((n) => [n, replaceRomanNumerals(n)]))];
};

export const getSearchSuffixes = (names: string[]) => {
  const suffixes = new Set<string>();

  for (const name of names) {
    const compactName = compactSearchText(name);

    for (let index = 0; index < compactName.length; index += 1) {
      suffixes.add(compactName.slice(index));
    }
  }

  return [...suffixes];
};

const SEARCH_FUZZY_GRAM_SIZE = 3;
const SEARCH_FUZZY_GRAM_COUNT = 3;

export const getSearchFuzzyGrams = (query: string) => {
  if (query.length <= SEARCH_FUZZY_GRAM_SIZE) {
    return query.length === SEARCH_FUZZY_GRAM_SIZE ? [query] : [];
  }

  const lastStart = query.length - SEARCH_FUZZY_GRAM_SIZE;
  const starts = new Set([0, Math.floor(lastStart / 2), lastStart]);

  return [...starts]
    .slice(0, SEARCH_FUZZY_GRAM_COUNT)
    .map((start) => query.slice(start, start + SEARCH_FUZZY_GRAM_SIZE));
};
