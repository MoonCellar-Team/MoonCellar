import { normalizeSearchText } from "../../../shared/utils";
import { replaceRomanNumerals } from "./title-match.utils";

export const SEARCH_RELEVANCE_FALLBACK_TIER = 4;

export const getSearchRelevanceTier = (query: string, name: string) => {
  if (name === query) return 0;
  if (`${name} `.startsWith(`${query} `)) return 1;
  if (` ${name} `.includes(` ${query} `)) return 2;
  if (name.includes(query)) return 3;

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
    for (let index = 0; index < name.length; index += 1) {
      suffixes.add(name.slice(index));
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
