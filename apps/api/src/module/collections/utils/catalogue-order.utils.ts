import type { PipelineStage } from "mongoose";
import type { IGetCustomListsRequest } from "@mooncellar/schemas";

export const CATALOGUE_FEATURED_LIKES = 10;

export const CATALOGUE_TIER = {
  featured: 1,
  system: 2,
  rest: 3,
} as const;

interface ICatalogueTierSource {
  likesCount?: number;
  isGenerated?: boolean;
}

export const getCatalogueTier = ({
  likesCount = 0,
  isGenerated,
}: ICatalogueTierSource): number => {
  if (isGenerated) return CATALOGUE_TIER.system;

  return likesCount > CATALOGUE_FEATURED_LIKES
    ? CATALOGUE_TIER.featured
    : CATALOGUE_TIER.rest;
};

export const getCatalogueTierStage = (): PipelineStage.AddFields => ({
  $addFields: {
    catalogueTier: {
      $cond: [
        { $ne: [{ $ifNull: ["$generator.kind", null] }, null] },
        CATALOGUE_TIER.system,
        {
          $cond: [
            {
              $gt: [{ $ifNull: ["$likesCount", 0] }, CATALOGUE_FEATURED_LIKES],
            },
            CATALOGUE_TIER.featured,
            CATALOGUE_TIER.rest,
          ],
        },
      ],
    },
  },
});

export const getCatalogueSortField = (
  sortBy: IGetCustomListsRequest["sortBy"]
): string => {
  if (sortBy === "name") return "nameNormalized";

  return sortBy === "popular" ? "popularity" : sortBy;
};

interface ICatalogueSortOptions {
  sortBy: IGetCustomListsRequest["sortBy"];
  sortOrder: IGetCustomListsRequest["sortOrder"];
  isSearch: boolean;
}

export const buildCatalogueSort = ({
  sortBy,
  sortOrder,
  isSearch,
}: ICatalogueSortOptions): Record<string, 1 | -1> => ({
  catalogueTier: 1,
  ...(isSearch ? { nameMatch: -1 } : {}),
  [getCatalogueSortField(sortBy)]: sortOrder === "asc" ? 1 : -1,
  ...(sortBy === "popular" ? { updatedAt: -1 } : {}),
  _id: -1,
});
