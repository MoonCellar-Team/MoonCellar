import { Metadata } from "next";
import { Suspense } from "react";
import {
  CharactersPage,
  CharactersPageSkeleton,
} from "@/src/lib/pages/CharactersPage";
import {
  hasCharactersFilters,
  parseCharactersQuery,
} from "@/src/lib/features/characters/model/characters-query.utils";
import { charactersApi } from "@/src/lib/shared/api";
import { JsonLd } from "@/src/lib/shared/ui/JsonLd";
import { getBreadcrumbJsonLd } from "@/src/lib/shared/utils/json-ld.utils";

export const metadata: Metadata = {
  title: "Characters",
  description:
    "Browse video game characters on MoonCellar and filter them by name, gender, species and country",
  keywords: [
    "video game characters",
    "game characters",
    "characters",
    "character database",
  ],
  alternates: {
    canonical: "/characters",
  },
};

type ISearchParams = Record<string, string | string[] | undefined>;

const toSearchParams = (searchParams: ISearchParams) => {
  const params = new URLSearchParams();

  Object.entries(searchParams).forEach(([key, value]) => {
    if (value === undefined) return;

    (Array.isArray(value) ? value : [value]).forEach((item) =>
      params.append(key, item)
    );
  });

  return params;
};

const CharactersPageIndex = async ({
  searchParams,
}: {
  searchParams: Promise<ISearchParams>;
}) => {
  const params = parseCharactersQuery(toSearchParams(await searchParams));

  const initialData = await charactersApi
    .getCatalogue(params)
    .then(({ data }) => data)
    .catch((error) => {
      console.error("Failed to load characters:", error);
      return undefined;
    });

  return (
    <>
      <JsonLd
        data={getBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Characters", path: "/characters" },
        ])}
      />
      <Suspense
        fallback={<CharactersPageSkeleton isFiltered={hasCharactersFilters(params)} />}
      >
        <CharactersPage initialParams={params} initialData={initialData} />
      </Suspense>
    </>
  );
};

export default CharactersPageIndex;
