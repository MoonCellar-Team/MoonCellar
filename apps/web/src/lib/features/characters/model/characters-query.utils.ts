import {
  CHARACTERS_PAGE_SIZE,
  CharactersSortBySchema,
  CharactersSortOrderSchema,
  IGetCharactersCatalogueRequest,
} from "@mooncellar/schemas";

type IQuerySource = { get: (key: string) => string | null };

const readNumber = (value: string | null) => {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : undefined;
};

const readText = (value: string | null, maxLength: number) => {
  const text = value?.trim();

  return text ? text.slice(0, maxLength) : undefined;
};

export const parseCharactersQuery = (
  query: IQuerySource
): IGetCharactersCatalogueRequest => {
  const sortBy = CharactersSortBySchema.safeParse(query.get("sortBy"));
  const sortOrder = CharactersSortOrderSchema.safeParse(query.get("sortOrder"));
  const search = readText(query.get("search"), 100);
  const gender = readText(query.get("gender"), 50);
  const species = readText(query.get("species"), 50);
  const country = readText(query.get("country"), 80);

  return {
    ...(search ? { search } : {}),
    ...(gender ? { gender } : {}),
    ...(species ? { species } : {}),
    ...(country ? { country } : {}),
    ...(sortBy.success && sortBy.data !== "name"
      ? { sortBy: sortBy.data }
      : {}),
    ...(sortOrder.success && sortOrder.data !== "asc"
      ? { sortOrder: sortOrder.data }
      : {}),
    page: readNumber(query.get("page")) ?? 1,
    take: CHARACTERS_PAGE_SIZE,
  };
};

export const buildCharactersQuery = (
  params: IGetCharactersCatalogueRequest
) => {
  const query = new URLSearchParams();

  params.search?.trim() && query.set("search", params.search.trim());
  params.gender?.trim() && query.set("gender", params.gender.trim());
  params.species?.trim() && query.set("species", params.species.trim());
  params.country?.trim() && query.set("country", params.country.trim());
  params.sortBy &&
    params.sortBy !== "name" &&
    query.set("sortBy", params.sortBy);
  params.sortOrder === "desc" && query.set("sortOrder", "desc");
  !!params.page &&
    Number(params.page) > 1 &&
    query.set("page", String(params.page));

  return query.toString();
};

export const pushCharactersQuery = (
  params: IGetCharactersCatalogueRequest
) => {
  const query = buildCharactersQuery(params);

  window.history.pushState(
    null,
    "",
    `/characters${query ? `?${query}` : ""}`
  );
};

export const hasCharactersFilters = (
  params: IGetCharactersCatalogueRequest
) =>
  !!params.search || !!params.gender || !!params.species || !!params.country;
