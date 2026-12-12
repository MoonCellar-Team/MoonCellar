"use client";

import { FC, useCallback, useMemo } from "react";
import { hashKey } from "@tanstack/react-query";
import {
  CHARACTERS_PAGE_SIZE,
  IGetCharactersCatalogueRequest,
  IGetCharactersCatalogueResponse,
} from "@mooncellar/schemas";
import { useCharactersCatalogueQuery } from "@/src/lib/entities/character/api/character.queries";
import { characterQueryKeys } from "@/src/lib/entities/character/api/character.query-keys";
import {
  hasCharactersFilters,
  parseCharactersQuery,
  pushCharactersQuery,
} from "@/src/lib/features/characters/model/characters-query.utils";
import { CharactersFilters } from "@/src/lib/features/characters/ui/CharactersFilters";
import { CharactersCards } from "@/src/lib/widgets/characters/CharactersCards";
import { useAdvancedRouter } from "@/src/lib/shared/hooks/useAdvancedRouter";
import { useAdultAwareTotal } from "@/src/lib/shared/hooks/useAdultAwareTotal";
import { useMinimumLoading } from "@/src/lib/shared/hooks/useMinimumLoading";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Box } from "@/src/lib/shared/ui/Box";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import { ExpandMenu } from "@/src/lib/shared/ui/ExpandMenu";
import { Pagination } from "@/src/lib/shared/ui/Pagination";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import {
  AppliedFilters,
  IAppliedFilter,
} from "@/src/lib/shared/ui/AppliedFilters";
import styles from "./CharactersPage.module.scss";

interface ICharactersPageProps {
  initialParams?: IGetCharactersCatalogueRequest;
  initialData?: IGetCharactersCatalogueResponse;
}

export const CharactersPage: FC<ICharactersPageProps> = ({
  initialParams,
  initialData,
}) => {
  const { queryString } = useAdvancedRouter();

  const params = useMemo(
    () => parseCharactersQuery(new URLSearchParams(queryString)),
    [queryString]
  );

  const seededData = useMemo(() => {
    if (!initialData || !initialParams) return undefined;

    return hashKey(characterQueryKeys.catalogue(params)) ===
      hashKey(characterQueryKeys.catalogue(initialParams))
      ? initialData
      : undefined;
  }, [params, initialParams, initialData]);

  const { data, isLoading: isCharactersLoading } = useCharactersCatalogueQuery(
    params,
    seededData
  );
  const isLoading = useMinimumLoading(isCharactersLoading);

  const changePage = useCallback(
    (page: number) => {
      if (page === params.page) return;

      pushCharactersQuery({ ...params, page });
    },
    [params]
  );

  const applied = useMemo<IAppliedFilter[]>(() => {
    const base = { ...params, page: 1 };
    const result: IAppliedFilter[] = [];

    if (params.search) {
      result.push({
        key: "search",
        label: `Name: ${params.search}`,
        onRemove: () => pushCharactersQuery({ ...base, search: undefined }),
      });
    }

    if (params.gender) {
      result.push({
        key: "gender",
        label: `Gender: ${params.gender}`,
        onRemove: () => pushCharactersQuery({ ...base, gender: undefined }),
      });
    }

    if (params.species) {
      result.push({
        key: "species",
        label: `Species: ${params.species}`,
        onRemove: () => pushCharactersQuery({ ...base, species: undefined }),
      });
    }

    if (params.country) {
      result.push({
        key: "country",
        label: `Country: ${params.country}`,
        onRemove: () => pushCharactersQuery({ ...base, country: undefined }),
      });
    }

    return result;
  }, [params]);

  const characters = data?.results ?? [];
  const total = data?.total ?? 0;
  const count = useAdultAwareTotal(total, data, seededData);
  const isFiltered = hasCharactersFilters(params);

  return (
    <>
      <BGImage />
      <ExpandMenu position="left" titleOpen="Filters">
        <CharactersFilters />
      </ExpandMenu>
      <Pagination
        take={CHARACTERS_PAGE_SIZE}
        total={total}
        isFixed
        isDisabled={isLoading}
        page={Number(params.page) || 1}
        onPageChange={changePage}
      />
      <Box
        contentStyle={{
          minHeight: "var(--page-height-available)",
          position: "relative",
          gap: "var(--gap-x4)",
        }}
      >
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Characters", href: "/characters" },
          ]}
        />
        <SectionTitle as="h1" count={isLoading ? undefined : count}>
          Characters
        </SectionTitle>
        <AppliedFilters
          filters={applied}
          onClearAll={() =>
            pushCharactersQuery({
              sortBy: params.sortBy,
              sortOrder: params.sortOrder,
            })
          }
        />
        {isLoading ? (
          <CharactersCards isLoading skeletonCount={CHARACTERS_PAGE_SIZE} />
        ) : !characters.length ? (
          <EmptyState
            className={styles.page__empty}
            title="No characters found"
            description={
              isFiltered
                ? "Nothing matches all of these filters. Remove one, or clear them all."
                : "Characters appear here as soon as their games are in the catalogue."
            }
          />
        ) : (
          <CharactersCards characters={characters} />
        )}
      </Box>
    </>
  );
};
